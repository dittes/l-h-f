// One reliable ordered game channel, plus optional peer-to-peer camera/audio.
// Only the peer holding the active game connection can establish a media call.
class RadioRoom {
  constructor(code,host,hooks) {
    this.code=code; this.host=host; this.hooks=hooks; this.alive=true;
    this.dest='dead-air-v1-'+code;
    this.peer=new Peer(host?this.dest:undefined,window.DEAD_AIR_CONFIG.peerOptions || {});
    this.peer.on('open',()=> {
      if(!this.alive)return;
      this.hooks.status(this.host?'Room open. Waiting for the archivist.':'Calling the dispatcher…');
      if(!this.host)this.dial();
    });
    this.peer.on('connection', c=>{
      if(!this.host||this.link){c.on('open',()=>{c.send({t:'full'});setTimeout(()=>c.close(),300)});return;}
      this.attach(c);
    });
    this.peer.on('call',call=>{
      if(!this.link?.open || this.link.peer!==call.peer){call.close();return;}
      if(this.call)this.clearCall();
      this.trackCall(call);call.answer(this.local || undefined);
    });
    this.peer.on('disconnected',()=>{
      if(!this.alive)return;
      this.hooks.status(this.link?.open?'Partner connected. Signaling interrupted.':'Signaling interrupted. Reopening the circuit…');
      setTimeout(()=>{if(this.alive&&!this.peer.destroyed && this.peer.disconnected)this.peer.reconnect()},1800);
    });
    this.peer.on('error',err=>{
      if(!this.alive)return;
      if(err.type==='peer-unavailable'){this.hooks.status('Dispatcher unavailable. Retrying the invite…');this.schedule();return;}
      if(err.type==='unavailable-id'){this.hooks.status('This dispatcher desk is already open. Close the other host tab, then reconnect.');return;}
      this.hooks.status('Connection issue. Check your network, then reconnect. ('+err.type+')');
    });
  }
  dial(){if(!this.alive||this.link?.open||this.peer.destroyed||this.peer.disconnected)return; this.attach(this.peer.connect(this.dest,{reliable:true,serialization:'json'}));}
  schedule(){if(this.host||!this.alive||this.full)return;clearTimeout(this.timer);this.timer=setTimeout(()=>{if(this.link&&!this.link.open)this.link.close();this.dial()},3200);}
  attach(c){
    this.link=c;
    const watchdog=setTimeout(()=>{if(this.link===c&&!c.open){c.close();this.link=null;this.hooks.status('Pairing timed out. Reconnect or check the invite.');this.schedule();}},16000);
    c.on('open',()=>{clearTimeout(watchdog);if(!this.alive)return;this.hooks.connected(true);this.hooks.status('Partner connected · direct case channel');this.announceMedia()});
    c.on('data',m=>{
      if(!this.alive || !m || typeof m!=='object' || this.link!==c)return;
      if(m.t==='full'){this.full=true;this.hooks.status('Both desks are occupied. Ask the dispatcher for a fresh room.');return;}
      if(m.t==='media'){this.remoteReady=!!m.ready;if(this.host)this.syncMedia();return;}
      this.hooks.data(m);
    });
    const lost=()=>{
      clearTimeout(watchdog);
      if(this.link!==c||!this.alive)return;
      this.link=null;this.remoteReady=false;this.clearCall();this.hooks.connected(false);
      if(!this.full)this.hooks.status(this.host?'Partner disconnected. Their invite can rejoin this case.':'Connection lost. Trying the dispatcher again…');
      this.schedule();
    };
    c.on('close',lost);c.on('error',lost);
  }
  send(m){if(this.link?.open)this.link.send(m);}
  announceMedia(){this.send({t:'media',ready:!!this.local});if(this.host)this.syncMedia();}
  syncMedia(){
    if(!this.link?.open)return;
    this.clearCall();
    if(this.local){const c=this.peer.call(this.link.peer,this.local);if(c)this.trackCall(c);}
    else if(this.remoteReady)this.send({t:'offer-media'});
  }
  offerMedia(){if(!this.host&&this.local&&this.link?.open){this.clearCall();const c=this.peer.call(this.link.peer,this.local);if(c)this.trackCall(c);}}
  trackCall(c){this.call=c;c.on('stream',stream=>{if(this.alive&&this.call===c)this.hooks.remote(stream)});const end=()=>{if(this.call===c){this.call=null;this.hooks.remote(null)}};c.on('close',end);c.on('error',end);}
  clearCall(){const c=this.call;this.call=null;if(c)c.close();this.hooks.remote(null);}
  async enableMedia(video){
    const s=await navigator.mediaDevices.getUserMedia({audio:true,video});
    if(!this.alive){s.getTracks().forEach(t=>t.stop());return;}
    if(this.local)this.local.getTracks().forEach(t=>t.stop());
    this.local=s;this.hooks.local(s);this.announceMedia();
  }
  stopMedia(){if(this.local)this.local.getTracks().forEach(t=>t.stop());this.local=null;this.hooks.local(null);this.clearCall();this.announceMedia();}
  close(){this.alive=false;clearTimeout(this.timer);if(this.local)this.local.getTracks().forEach(t=>t.stop());this.clearCall();this.link?.close();this.peer.destroy();}
}

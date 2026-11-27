'use strict';
const $=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const icons={
 'volume-off':'<path d="M3 9v6h4l5 4V5L7 9zM16 9l6 6m0-6-6 6"/>',
 'volume':'<path d="M3 9v6h4l5 4V5L7 9zM16 8q5 4 0 8m3-11q8 7 0 14"/>',
 'headset':'<path d="M4 14v-3a8 8 0 0 1 16 0v5M4 13h4v7H5q-2 0-2-2v-3q0-2 1-2zm16 0h-4v7h2q3 0 3-3v-2z"/>',
 'users':'<circle cx="9" cy="8" r="3"/><path d="M2 20v-2a7 7 0 0 1 14 0v2m-1-15q6 1 3 6m0 3q4 1 4 6"/>',
 'radio':'<circle cx="12" cy="12" r="1.5"/><path d="M8 8a6 6 0 0 0 0 8m8-8a6 6 0 0 1 0 8M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
 'arrow-right':'<path d="M3 12h17m-7-7 7 7-7 7"/>','chevron-right':'<path d="m9 5 7 7-7 7"/>','activity':'<path d="M2 12h5l3-8 4 16 3-8h5"/>'};
function icon(n){return '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+icons[n]+'</svg>';}
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
let audioCtx,sound=false,toastTimer,witnessTimer,mediaBusy=false;
let active=null,role='dispatcher',solo=false,code='',link=null,connected=false,displayRole='dispatcher',frequency=0,tapePosition=0,chats=[];
const bands=['82.1','84.6','87.2','91.4','93.8'];
const labels={dispatcher:'Dispatcher',archivist:'Archivist'};
const CASE=CaseFile;
function toast(msg){$('toast').textContent=msg;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2800);}
function tone(pattern,force=false,base=490){if(!sound&&!force)return;try{audioCtx ||= new (window.AudioContext||window.webkitAudioContext)();audioCtx.resume().catch(()=>{});let when=audioCtx.currentTime+.045;for(const n of pattern){const osc=audioCtx.createOscillator(),gain=audioCtx.createGain(),dur=n*.11;osc.frequency.value=base;osc.type='sine';gain.gain.setValueAtTime(.0001,when);gain.gain.exponentialRampToValueAtTime(.07,when+.015);gain.gain.exponentialRampToValueAtTime(.0001,when+dur);osc.connect(gain).connect(audioCtx.destination);osc.start(when);osc.stop(when+dur+.01);when+=dur+.12;}}catch{}}
function speak(line){if(!sound||!window.speechSynthesis)return;speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(line);u.lang='en-GB';u.rate=.91;u.pitch=.85;speechSynthesis.speak(u);}
function toggleSound(){sound=!sound;$('soundLabel').textContent=sound?'Sound on':'Sound off';$('soundBtn').firstElementChild.innerHTML=icon(sound?'volume':'volume-off');$('soundBtn').setAttribute('aria-pressed',String(sound));$('soundBtn').setAttribute('aria-label',sound?'Turn game sound off':'Turn game sound on');if(sound)tone([1]);else window.speechSynthesis?.cancel();}
function btn(id,label,cls='mini',value=''){return '<button type="button" class="'+cls+'" data-act="'+id+'" data-value="'+esc(value)+'">'+label+'</button>';}
function mod(body){$('modalBody').innerHTML=body;if(!$('modal').open)$('modal').showModal();}
function closeMod(){if($('modal').open)$('modal').close();}
function manual(){mod('<div class="eyebrow-line">OPERATOR HANDBOOK</div><h2>Field manual</h2><h3>Bring a second pair of ears</h3><p>Open a co-op room and send the private invite to one friend. You take dispatch. They take the archive. Begin when both desks show a connection.</p><h3>Read your evidence aloud</h3><p>Compare the things only your desk can hear or see. Speak over the call or use operator messages. Camera and microphone are optional. Every recording has a transcript.</p><h3>Working the night shift alone?</h3><p>Play solo and switch desks to inspect both sets of clues. Each stage also has a hint. There is no real-time deadline.</p>'+(!active?btn('joinform','Enter a room code','outline'):'')+' <p class="fine">A fictional case with themes of loss at sea.</p>');}
const previews=[
 ()=>'<div class="eyebrow-line">AUD / 01 &nbsp; · &nbsp; AUDIO INTERCEPT</div><h2>Emergency band</h2><p>At 02:14 the coastal receiver caught a carrier on a frequency struck from the night roster. The operator left this test fragment on the desk.</p><div class="plate"><span class="micro">PRELIMINARY RECORDING</span><p>Two short bursts. A pause. Then the line opens.</p>'+btn('sample','▷ Play fragment')+'</div><p class="fine">The live call sign becomes available at the dispatcher’s desk.</p>',
 ()=>'<div class="eyebrow-line">IMG / 02 &nbsp; · &nbsp; SURVEILLANCE STILL</div><h2>Station 04</h2><img class="dialog-img" src="assets/station.webp" alt="A red mast beacon above the lit relay building"><p>Northmere’s coastal relay was decommissioned twelve years ago. At 02:16 the mast light came on. The bureau camera caught a lit window in the old tape room.</p>',
 ()=>'<div class="eyebrow-line">DOC / 03 &nbsp; · &nbsp; ARCHIVE RECORD</div><h2>Shift register</h2><div class="plate"><span class="micro">STATION 04 / FINAL NIGHT SHIFT</span><table><tr><th>Entry</th><th>Disposition</th></tr><tr><td>Weather bulletin</td><td>Filed</td></tr><tr><td>Ferry traffic</td><td>None received</td></tr><tr><td>Operator signature</td><td>Missing</td></tr></table></div><p>A single register survived the closure. Someone has underlined “None received” hard enough to mark the page beneath.</p>'];
function drawWave(){const c=$('wave'),w=c.clientWidth,h=c.clientHeight;if(!w||!h)return;const d=window.devicePixelRatio||1;c.width=w*d;c.height=h*d;const ctx=c.getContext('2d');ctx.scale(d,d);ctx.strokeStyle='#aac3ad';for(let x=0;x<w;x+=2){const t=x/w,edge=Math.sin(Math.PI*t)**.6;const amp=(.04+Math.abs(Math.sin(t*37)*Math.cos(t*18))*.9)*(.23+.77*Math.abs(Math.sin(x*921.81)))*h*.41*edge;ctx.beginPath();ctx.moveTo(x,h*.55-amp);ctx.lineTo(x,h*.55+amp);ctx.stroke()}ctx.fillStyle='#8da598';ctx.fillRect(0,h*.55,w,.6);}
new ResizeObserver(drawWave).observe($('wave'));
function parseCode(raw){const s=String(raw||'').trim().toLowerCase();return /^(?:.*#room=)?([a-f0-9]{16})$/.exec(s)?.[1]||'';}
function createCode(){return [...crypto.getRandomValues(new Uint8Array(8))].map(n=>n.toString(16).padStart(2,'0')).join('');}
function invite(){if(location.protocol==='file:')return code;return location.href.split(/[?#]/)[0]+'#room='+code;}
function joinForm(){mod('<div class="eyebrow-line">INCOMING ASSIGNMENT</div><h2>Join the archive desk</h2><p>Paste the room code or the private link from your dispatcher.</p><form id="joinForm" class="caseform"><label for="joinValue">Invite or room code</label><input id="joinValue" required autocomplete="off"><div class="row"><button class="primary">Join room →</button></div><div role="status" class="case-error" id="joinError"></div></form>');}
function offerJoin(c){mod('<div class="eyebrow-line">INCOMING ASSIGNMENT</div><h2>The other desk is yours.</h2><p>A dispatcher has invited you to investigate Station 04. You hold the bureau’s archive and frequency index.</p>'+btn('guest','Take the archive desk →','primary',c));}
function save(){if(!active||(!solo&&role!=='dispatcher'))return;try{sessionStorage.setItem('dead-air-session',JSON.stringify({active,code,solo,role,chats:chats.slice(-60)}));}catch{}}
function restore(){try{return JSON.parse(sessionStorage.getItem('dead-air-session')||'null')}catch{return null}}
function begin(mode,roomCode,saved){
 closeMod();solo=mode==='solo';role=mode==='guest'?'archivist':'dispatcher';displayRole=role;code=roomCode||createCode();connected=false;frequency=0;tapePosition=0;chats=saved?.chats||[];active=saved?.active||CASE.fresh();
 if(!saved&&solo)CASE.action(active,'start','',role,true);
 if(mode==='guest')active.stage=0;
 $('desk').hidden=true;$('room').hidden=false;$('mediaNote').textContent='';$('comms').hidden=solo;$('netStatus').textContent=solo?'Solo circuit · both desks available':'Opening signaling channel…';$('localVid').srcObject=null;$('remoteVid').srcObject=null;videos();render();drawChat();window.scrollTo(0,0);
 if(!solo)connect();
 save();
}
function connect(){
 if(link)link.close();link=null;connected=false;stream('local',null);stream('remote',null);$('mediaNote').textContent='';$('netStatus').textContent='Opening signaling channel…';render();
 try{link=new RadioRoom(code,role==='dispatcher',{
 status:s=>{$('netStatus').textContent=s;},
 connected:ok=>{connected=ok;render();if(ok&&role==='dispatcher'){link.send({t:'state',s:active});link.send({t:'history',chats:chats.slice(-60)})}},
 data:receive,local:s=>stream('local',s),remote:s=>stream('remote',s)});}
 catch(e){$('netStatus').textContent='Connection unavailable. Check browser WebRTC support and reconnect.';}
}
function receive(m){
 if(m.t==='offer-media'){link?.offerMedia();return;}
 if(m.t==='state'&&role==='archivist'&&m.s?.v===1 && Number.isInteger(m.s.stage)&&m.s.stage>=0&&m.s.stage<=6 && ['band','reel','key'].every(k=>Number.isInteger(m.s[k])&&m.s[k]>=0&&m.s[k]<3)&&Array.isArray(m.s.asked)&&m.s.votes){const old=active;active=m.s;render();transition(old);return;}
 if(m.t==='act'&&role==='dispatcher'&&m.stage===active.stage){submit(m.a,m.value,'archivist');return;}
 if(m.t==='error'){errorText(String(m.text||'').slice(0,220));return;}
 if(m.t==='leave'){toast('Your partner left the desk.');return;}
 if(m.t==='chat'&&typeof m.msg==='string'){addChat(role==='dispatcher'?'archivist':'dispatcher',m.msg.slice(0,300));return;}
 if(m.t==='history'&&role==='archivist'&&Array.isArray(m.chats)){chats=m.chats.slice(-60).filter(x=>labels[x.who]&&typeof x.msg==='string');drawChat();}
}
function transition(old){
 if(active.stage===2 && old.stage!==2)tone([2,2,2],false,670);
 if(active.answered&&!old.answered)speak(CASE.testimony.entrance);
 if(active.asked.length>old.asked.length)speak(CASE.testimony[active.asked.at(-1)]);
 if(active.stage===3&&old.stage===2)speak(CASE.testimony.exit);
 if(active.stage===6&&old.stage!==6)tone([1,2,3],false,600);
 if(active.stage===2&&active.asked.length && (solo||role==='dispatcher')){clearTimeout(witnessTimer);witnessTimer=setTimeout(()=>{if(active?.stage===2&&(solo||connected))submit('hangup','')},26000);}
}
function submit(a,value='',who=role){
 if(!active)return;if(!solo&&!connected){errorText('Both desks need to be connected. Your case stays here while your partner rejoins.');return;}
 if(!solo&&role==='archivist'){link.send({t:'act',a,value,stage:active.stage});return;}
 const old=structuredClone(active),err=CASE.action(active,a,value,who,solo);
 if(err){if(!solo&&who!==role)link.send({t:'error',text:err});else errorText(err);return;}
 save();if(!solo)link.send({t:'state',s:active});render();transition(old);
}
function errorText(msg){const el=$('caseError');if(el)el.textContent=msg;else toast(msg);}
function stream(which,s){$(which+'Vid').srcObject=s;if(s)$(which+'Vid').play().catch(()=>{$('mediaNote').textContent='Use “Play partner audio” to start the incoming stream.'});videos();controls();}
function videos(){const l=!!$('localVid').srcObject,r=!!$('remoteVid').srcObject;$('videoArea').className=(l||r?'has-stream ':'')+(l&&r?'both':'');$('localVid').classList.toggle('visible',l);$('remoteVid').classList.toggle('visible',r);}
function controls(){
 if(!active)return;
 if(solo){$('callControls').innerHTML=btn('manual','Field manual');return;}
 const s=$('localVid').srcObject, av=s?.getAudioTracks()[0], vid=s?.getVideoTracks()[0];
 $('callControls').innerHTML=(s?btn('mute',av?.enabled?'Mute mic':'Unmute mic')+(vid?btn('camera',vid.enabled?'Hide video':'Show video'):btn('av','Add camera'))+btn('stopmedia','End media'):btn('av','Enable video & mic')+btn('voice','Voice only'))+(!connected?btn('reconnect','Reconnect'):'')+($('remoteVid').srcObject?btn('playremote','Play partner audio'):'');
}
function addChat(who,msg){chats.push({who,msg});chats=chats.slice(-60);drawChat();save();}
function drawChat(){$('messages').innerHTML=chats.map(x=>'<p class="chatline"><b>'+esc(labels[x.who])+'</b>'+esc(x.msg)+'</p>').join('');$('messages').scrollTop=$('messages').scrollHeight;$('message').disabled=!connected;$('chat').querySelector('button').disabled=!connected;}
function plate(title,body){return '<div class="plate"><span class="micro">'+title+'</span>'+body+'</div>';}
function hint(body){return '<details><summary>Request a hint</summary><p>'+body+'</p></details>';}
function roleSwitch(){return solo&&[1,3,4].includes(active.stage)?'<div class="rolebar"><span>Inspect desk</span>'+['dispatcher','archivist'].map(r=>'<button class="mini" data-act="switch" data-value="'+r+'" aria-pressed="'+(displayRole===r)+'">'+labels[r]+'</button>').join('')+'</div>':'';}
function roleHeader(){return '<div class="stepstrip">'+[1,2,3,4,5].map(i=>'<span class="'+(active.stage>=i?'on':'')+'"></span>').join('')+' &nbsp; '+esc(CASE.starts[active.stage]).toUpperCase()+'</div>';}
function render(){
 if(!active)return;const s=active,desk=solo?displayRole:role,d=desk==='dispatcher';
 $('roleLabel').textContent=solo?'SOLO INVESTIGATION':labels[role].toUpperCase()+' DESK';$('stepLabel').textContent=solo?'SOLO CIRCUIT':(connected?'02 / 02':'01 / 02')+' OPERATORS';controls();drawChat();
 let html=roleHeader();
 if(s.stage===0){
 html+='<h2>'+(role==='dispatcher'?'Open the second desk.':'Archive desk on standby.')+'</h2><p>'+(role==='dispatcher'?'Invite one partner into the bureau archive. You have the receiver, and they have the records that tell you what you’re hearing.':'Your dispatcher will open the case once your two desks connect. Your frequency directory is ready.')+'</p>';
 if(role==='dispatcher'){html+=plate('PRIVATE ROOM INVITE','<div class="codebox"><input class="invite-input" value="'+esc(invite())+'" readonly aria-label="Private room invite">'+btn('copy','Copy invite')+'</div><p class="fine">Room code &nbsp; <b>'+esc(code)+'</b></p>'+(/^(localhost|127\.0\.0\.1)$/.test(location.hostname)||location.protocol==='file:'?'<p class="fine">Playing from a local copy? Give your partner the same edition and this code. They can select “Join with code” at the case desk. A self-hosted server needs a reachable address.</p>':''))+'<button class="primary" data-act="start" '+(connected?'':'disabled')+'>Begin investigation →</button>';}
 } else if(s.stage===1) {
 html+='<h2>Find the live frequency.</h2><p>A repeating call sign is buried in the emergency band. Match its rhythm to a relay in the archive, then tune the dispatcher’s receiver.</p>'+roleSwitch();
 if(d){const c=CASE.channels[s.band];html+=plate('DISPATCH / CARRIER CAPTURE',btn('pulse','▷ Play call sign')+'<p>Pulse transcript &nbsp; <b>'+c.pattern+'</b></p>')+'<div class="row"><div class="dial">'+btn('dial','−','mini','-1')+'<output id="mhz">'+bands[frequency]+' MHz</output>'+btn('dial','+','mini','1')+'</div>'+btn('tune','Lock frequency','primary')+'</div>';}
 else html+=plate('ARCHIVE / RELAY DIRECTORY','<table><tr><th>Relay</th><th>Call sign</th><th>MHz</th></tr>'+CASE.channels.map(c=>'<tr><td>'+c.bird+'</td><td>'+c.pattern+'</td><td>'+c.mhz+'</td></tr>').join('')+'</table><p class="fine">Tell dispatch which frequency matches the pulse order.</p>');
 html+=hint('Compare all three pulses in order. The dispatcher uses − and + to set the frequency.');
 } else if(s.stage===2){
 html+='<h2>'+(s.answered?'An open line.':'Someone is calling.')+'</h2><div class="witness"><span>'+(s.answered?'● CONNECTED / MARA VENN':'○ INCOMING / UNKNOWN CALLER')+'</span></div>';
 if(!s.answered)html+='<p>A third voice has broken into your circuit. The signal is coming from the station’s tape room.</p>'+btn('answer','Pick up the line','primary');
 else{html+='<p class="transcript">“'+CASE.testimony.entrance+'”</p>'+s.asked.map(q=>'<p class="transcript">“'+CASE.testimony[q]+'”</p>').join('')+'<div class="row">'+(!s.asked.includes('name')?btn('ask','Who was on the ferry?','outline','name'):'')+(!s.asked.includes('clock')?btn('ask','How do we find the reel?','outline','clock'):'')+(s.asked.length?btn('hangup','Trace the reel →','primary'):'')+'</div>'+(s.asked.length?'<p class="fine">Her signal is fading. A transcript stays with the case.</p>':'');}
 } else if(s.stage===3){
 html+='<h2>Trace the original reel.</h2><p>Mara has dropped off the circuit. Her brother’s last call was filed under the wrong time. Identify the reel that carries the original signal.</p>'+roleSwitch();
 if(d)html+=plate('DISPATCH / MAINTENANCE SLIP','<p>Receiver at handoff &nbsp; <strong>02:17:08</strong></p><p>Station clock ran <strong>'+CASE.drift[s.reel]+' fast</strong>.</p><p class="fine">The archive uses true time. Give your archivist the corrected timestamp.</p>');
 else html+=plate('ARCHIVE / REEL REGISTER','<table><tr><th>True time</th><th>Spool</th></tr>'+[2,0,1].map(i=>'<tr><td>'+CASE.reels[i].time+'</td><td>'+CASE.reels[i].id+'</td></tr>').join('')+'</table>')+'<form id="reelForm" class="caseform"><label for="reelId">Retrieve a reel</label><div class="row"><select id="reelId" required><option value="">Choose spool</option>'+CASE.reels.map(r=>'<option>'+r.id+'</option>').join('')+'</select><button class="primary">Load reel</button></div></form>';
 html+=hint('A fast clock reads later than the true time. Subtract the correction from the handoff timestamp.');
 } else if(s.stage===4){
 html+='<h2>Splice the missing words.</h2><p>The weather report ends eleven seconds early. Three strips from Eli’s testimony are still on the reel. Rebuild his verification phrase to restore the recording.</p>'+roleSwitch();
 if(d)html+=plate('DISPATCH / PLAYBACK ORDER','<span class="bigcode">'+CASE.keys[s.key].map(n=>'0'+n).join(' → ')+'</span><p class="fine">Ask the archive for the word attached to each strip.</p>')+'<form id="spliceForm" class="caseform"><label for="phrase">Three-word verification phrase</label><div class="row"><input id="phrase" maxlength="60" required placeholder="First · second · third" autocomplete="off"><button class="primary">Restore audio</button></div></form>';
 else html+=tapeDeck();
 html+=hint('Read each numbered strip from the archive, following the sequence printed at dispatch.');
 } else if(s.stage===5){
 html+='<h2>Decide who hears it.</h2><p>The last eleven seconds are intact. Eli called before the ferry sailed. Someone filed the warning beneath the weather.</p>'+plate('RESTORED AUDIO / ELI VENN','<p class="transcript">“Northmere, the harbor light is out. Hold the ferry. Please tell my sister I called.”</p>'+btn('eli','▷ Play testimony'))+'<p>Mara asks you to make the choice together. Air the warning with her name withheld, or seal the signed master for the families to claim.</p><div class="decision">'+['air','seal'].map((v,i)=>btn('vote',(s.votes[role]===v?'✓ ':'')+(i?'Seal the signed master':'Air the anonymous testimony'),'choice'+(s.votes[role]===v?' sel':''),v)).join('')+'</div>';
 if(!solo){html+='<p class="fine">Dispatch · '+voteLabel(s.votes.dispatcher)+' &nbsp; / &nbsp; Archive · '+voteLabel(s.votes.archivist)+'. Both desks must agree. You can change your vote.</p>';}
 } else {
 html+='<h2>'+(s.ending==='air'?'The coast is listening.':'The master is in their hands.')+'</h2><p>'+(s.ending==='air'?'At dawn, fishing boats along the coast play Eli’s warning back to the bureau. For the first time in twelve years, the official frequency carries his voice. Mara’s name stays off the air.':'At dawn, the first family signs for the original tape. Mara puts her name beside her brother’s in the register. Outside, the harbor is quiet. This time the families decide when the coast will hear it.')+'</p><div class="receipt"><span class="micro">NORTHMERE / DECLASSIFIED RECEIPT</span><strong>Signal recovered.</strong><span class="fine">Case 001 · '+(s.ending==='air'?'Open frequency ending':'Sealed archive ending')+'</span></div><p>Send the next shift a spoiler-free transmission. It opens a fresh case desk.</p><div class="row">'+btn('share','Share transmission ↗','primary')+btn('card','Save signal card','outline')+btn('finish','Return to case desk')+'</div>';
 }
 if(s.stage>=3&&s.stage<=5){html+='<details class="ledger"><summary>Witness transcript</summary><p>“'+CASE.testimony.entrance+'”</p>'+s.asked.map(q=>'<p>“'+esc(CASE.testimony[q])+'”</p>').join('')+'<p>“'+CASE.testimony.exit+'”</p></details>';}
 $('console').innerHTML=html+'<div class="case-error" role="status" id="caseError"></div>';
}
function tapeCue(){
 const index=[16,54,91].findIndex(n=>Math.abs(n-tapePosition)<=7);
 return index<0?{tag:'TAPE LEADER',word:'Magnetic hiss'}:{tag:'STRIP 0'+(index+1),word:CASE.strips[active.reel][index]};
}
function tapeReadout(){
 const cue=tapeCue();
 return '<span class="micro">'+cue.tag+' &nbsp; / &nbsp; '+(tapePosition/10).toFixed(1)+' s</span><strong>'+cue.word+'</strong>';
}
function tapeDeck(){
 return '<img class="tape" src="assets/tape.webp" alt="Microcassette recovered from the ferry archive">'+plate('ARCHIVE / REEL TRANSPORT',
 '<p>Jog the tape through its three marked sections. Read each strip number and recovered word to dispatch.</p><div class="transport"><div class="trackzones"></div><input type="range" min="0" max="110" value="'+tapePosition+'" id="jog" step="1" aria-label="Tape position in tenths of a second"></div><div class="cue" id="cue" aria-live="polite">'+tapeReadout()+'</div><div class="row">'+btn('nextsplice','Next splice →')+btn('listenstrip','▷ Listen here')+'</div>');
}
document.addEventListener('input',e=>{if(e.target.id==='jog'){tapePosition=Number(e.target.value);$('cue').innerHTML=tapeReadout();}});
function voteLabel(v){return v==='air'?'Air testimony':v==='seal'?'Seal master':'Undecided';}
function leave(){
 if(link){link.send({t:'leave'});link.close();link=null;}
 clearTimeout(witnessTimer);window.speechSynthesis?.cancel();active=null;connected=false;mediaBusy=false;chats=[];try{sessionStorage.removeItem('dead-air-session')}catch{}
 history.replaceState(null,'',location.href.split('#')[0]);$('room').hidden=true;$('desk').hidden=false;closeMod();window.scrollTo(0,0);drawWave();
}
async function copyText(text,msg){
 try{await navigator.clipboard.writeText(text);toast(msg);}
 catch{mod('<div class="eyebrow-line">COPY TRANSMISSION</div><h2>Copy this message.</h2><textarea id="copyBox" class="invite-input" rows="4" readonly>'+esc(text)+'</textarea>');$('copyBox').select();}
}
function shareURL(){return ['http:','https:'].includes(location.protocol)&&!['127.0.0.1','localhost','::1','[::1]'].includes(location.hostname)?location.origin+location.pathname+'#signal=0217':'';}
async function share(){const shareCopy='At 02:17 a station that closed twelve years ago rang again. '+(solo?'I':'We')+' picked up. Would you? — DEAD AIR / Case 001';const url=shareURL();if(navigator.share)try{await navigator.share({title:'Dead Air / 02:17',text:shareCopy,...(url?{url}:{})});return;}catch(e){if(e.name==='AbortError')return;}await copyText(shareCopy+(url?'\n'+url:''),'Transmission copied.');}
async function card(){
 try{
 const c=document.createElement('canvas');c.width=1200;c.height=630;const ctx=c.getContext('2d');
 const img=new Image();img.src='assets/station.webp';await img.decode();await document.fonts.ready;
 ctx.fillStyle='#0c1612';ctx.fillRect(0,0,1200,630);
 if(location.protocol!=='file:'||img.src.startsWith('data:'))ctx.drawImage(img,0,0,1200,630);
 const grad=ctx.createLinearGradient(0,0,1200,200);grad.addColorStop(0,'#08100df5');grad.addColorStop(1,'#08100d38');ctx.fillStyle=grad;ctx.fillRect(0,0,1200,630);
 ctx.strokeStyle='#7e8b78';ctx.strokeRect(24,24,1152,582);
 ctx.fillStyle='#ff674c';ctx.fillRect(60,68,100,5);ctx.font='20px Plex,monospace';ctx.fillText('NORTHMERE SIGNAL BUREAU    /    CASE 001',60,122);
 ctx.fillStyle='#efeee5';ctx.font='700 101px Condensed,sans-serif';ctx.fillText('IF IT RINGS AT 02:17,',55,280);ctx.fillText('PICK UP.',55,378);
 ctx.font='26px Barlow,sans-serif';ctx.fillText('A transmission for the next shift.',60,454);
 ctx.fillStyle='#ff674c';ctx.font='700 40px Condensed,sans-serif';ctx.fillText('DEAD AIR',60,557);
 ctx.fillStyle='#d4d9cd';ctx.font='16px Plex,monospace';ctx.fillText('CO-OP SIGNAL MYSTERY',209,553);
 c.toBlob(blob=>{if(!blob){toast('Could not create the card.');return;}const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Dead-Air-0217.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),4000);toast('Signal card saved.');},'image/png');
 }catch{toast('The card could not be saved in this browser. Use Share transmission.');}
}
async function media(video){
 if(!link||mediaBusy)return;const room=link;mediaBusy=true;
 try{if(!navigator.mediaDevices?.getUserMedia)throw new Error('Open the game with HTTPS or on localhost to use devices.');await room.enableMedia(video);if(link===room)$('mediaNote').textContent='You control what your partner can hear and see.';}
 catch(e){if(link===room)$('mediaNote').textContent=e.name==='NotAllowedError'?'Device access declined. Operator messages are available.':e.name==='NotFoundError'?'No matching device. Try voice only or use messages.':e.message||'Device unavailable. Use messages.';}
 finally{mediaBusy=false;if(active)controls();}
}
document.addEventListener('click',async e=>{
 const f=e.target.closest('[data-file]');if(f){mod(previews[Number(f.dataset.file)]());return;}
 const b=e.target.closest('[data-act]');if(!b)return;const a=b.dataset.act,v=b.dataset.value;
 switch(a){
 case 'manual':manual();break;case 'close':closeMod();break;case 'sound':toggleSound();break;
 case 'home':if(active){if(active.stage===6)leave();else document.querySelector('[data-act="leave"]').click();}else window.scrollTo(0,0);break;
 case 'joinform':joinForm();break;case 'guest':begin('guest',v);break;
 case 'host':begin('host');break;case 'solo':begin('solo');break;
 case 'reconnect':connect();break;
 case 'copy':await copyText(invite(),'Private invite copied.');break;
 case 'sample':tone([1,1],true,380);break;case 'pulse':tone(CASE.channels[active.band].tones,true);break;
 case 'switch':displayRole=v;render();break;
 case 'nextsplice':tapePosition=[16,54,91].find(n=>n>tapePosition+2)??16;$('jog').value=tapePosition;$('cue').innerHTML=tapeReadout();break;
 case 'listenstrip':{const cue=tapeCue();if(cue.tag==='TAPE LEADER')tone([2],true,160);else{if(!sound)toggleSound();speak(cue.word);}break;}
 case 'dial':frequency=(frequency+Number(v)+bands.length)%bands.length;$('mhz').textContent=bands[frequency]+' MHz';tone([1],false,210+frequency*30);break;
 case 'tune':submit(a,bands[frequency]);break;case 'ask':case 'vote':submit(a,v);break;
 case 'answer':case 'hangup':case 'start':submit(a);break;
 case 'av':await media(true);break;case 'voice':await media(false);break;
 case 'mute':case 'camera':{const t=a==='mute'?link?.local?.getAudioTracks()[0]:link?.local?.getVideoTracks()[0];if(t)t.enabled=!t.enabled;controls();break;}
 case 'stopmedia':link?.stopMedia();break;case 'playremote':$('remoteVid').play().catch(()=>toast('Audio playback is unavailable.'));break;
 case 'eli':if(!sound)toggleSound();speak('Northmere, the harbor light is out. Hold the ferry. Please tell my sister I called.');break;
 case 'leave':mod('<div class="eyebrow-line">END SESSION</div><h2>Leave this desk?</h2><p>'+(role==='dispatcher'?'Leaving closes your case and releases your camera and microphone.':'You can rejoin while the dispatcher keeps the room open.')+'</p><div class="row">'+btn('close','Stay on duty','outline')+btn('finish','Leave desk','primary')+'</div>');break;
 case 'finish':leave();break;case 'share':await share();break;case 'card':await card();break;
 }
});
document.addEventListener('submit',e=>{e.preventDefault();switch(e.target.id){
 case 'chat':{const text=$('message').value.trim();if(!connected||!text)return;link.send({t:'chat',msg:text});addChat(role,text);$('message').value='';break;}
 case 'joinForm':{const c=parseCode($('joinValue').value);if(!c){$('joinError').textContent='Use the full invite or the 16-character room code.';return;}history.replaceState(null,'','#room='+c);begin('guest',c);break;}
 case 'reelForm':submit('reel',$('reelId').value);break;case 'spliceForm':submit('restore',$('phrase').value);break;
}});
$('modal').addEventListener('click',e=>{if(e.target===$('modal')){const r=$('modal').getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeMod();}});
window.addEventListener('pagehide',()=>{save();if(link)link.close();});
window.addEventListener('pageshow',e=>{if(e.persisted&&active&&!solo)connect();});
const saved=restore(), incoming=parseCode(location.hash.slice(1).replace(/^room=/,''));
if(incoming)offerJoin(incoming);
else if(location.hash==='#signal=0217')mod('<div class="eyebrow-line">FORWARDED SIGNAL / 02:17</div><h2>You heard it too.</h2><p>The last shift left you a message. “If Station 04 rings, get someone on the other desk before you answer.”</p>'+btn('close','Read the case file →','primary'));
else if(saved?.active?.v===1 && saved.role==='dispatcher')begin(saved.solo?'solo':'host',saved.code,saved);
$('soundBtn').setAttribute('aria-label','Turn game sound on');

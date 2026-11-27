// The host owns the case. Both desks submit the same small set of actions.
// View-filtered evidence is a cooperative game convention, not a secrecy boundary.
const CaseFile = (() => {
  const channels = [
    {pattern:'short · long · short', tones:[1,3,1], mhz:'84.6', bird:'Wren'},
    {pattern:'long · short · short', tones:[3,1,1], mhz:'87.2', bird:'Rook'},
    {pattern:'short · short · long', tones:[1,1,3], mhz:'91.4', bird:'Tern'}
  ];
  const reels = [
    {time:'02:15:38', id:'F-12'},
    {time:'02:16:38', id:'F-19'},
    {time:'02:14:38', id:'F-08'}
  ];
  const strips = [['HARBOR','LIGHT','HELD'],['WATER','LINE','OPEN'],['FERRY','BELL','HEARD']];
  const keys = [[3,1,2],[2,3,1],[1,3,2]];
  const drift = ['1 min 30 sec','30 sec','2 min 30 sec'];
  const starts = ['Unconfirmed','Carrier recovered','Caller on circuit','Reel search','Restore the testimony','Release decision','Case closed'];
  function fresh() {
    const seed = new Uint32Array(3); crypto.getRandomValues(seed);
    return {v:1,stage:0,band:seed[0]%3,reel:seed[1]%3,key:seed[2]%3,asked:[],votes:{},ending:'',started:0};
  }
  function action(s, type, value, role, solo) {
    const dispatcher=solo || role==='dispatcher', archivist=solo || role==='archivist';
    switch (type) {
      case 'start':
        if(s.stage!==0 || !dispatcher) break;
        s.stage=1;s.started=Date.now();return;
      case 'tune':
        if(s.stage!==1 || !dispatcher) break;
        if(value!==channels[s.band].mhz) return 'Only static. Compare the complete three-pulse call sign with the archive index.';
        s.stage=2;return;
      case 'answer':
        if(s.stage!==2 || s.answered) break;
        s.answered=true;return;
      case 'ask':
        if(s.stage!==2||!s.answered||!['name','clock'].includes(value)||s.asked.includes(value)) break;
        s.asked.push(value);return;
      case 'hangup':
        if(s.stage!==2||!s.asked.length) break;
        s.stage=3;return;
      case 'reel':
        if(s.stage!==3 || !archivist) break;
        if(value!==reels[s.reel].id) return 'That reel contains the scheduled weather report. Check the fast clock against the register.';
        s.stage=4;return;
      case 'restore': {
        if(s.stage!==4 || !dispatcher) break;
        const expected=keys[s.key].map(n=>strips[s.reel][n-1]).join(' ');
        if(typeof value!=='string'||value.toUpperCase().replace(/[^A-Z]+/g,' ').trim()!==expected) return 'The splice is out of sequence. Read the three tags in the order recorded by the desk.';
        s.stage=5;return;
      }
      case 'vote':
        if(s.stage!==5||!['air','seal'].includes(value)) break;
        s.votes[role]=value;
        if(solo || (s.votes.dispatcher && s.votes.dispatcher===s.votes.archivist)){s.ending=value;s.stage=6;}
        return;
    }
    return 'That control is unavailable at this desk or the case has already moved on.';
  }
  const testimony = {
    entrance:'You found me. Keep this circuit open. At dawn they empty the spool. After that, the last thing my brother ever said will be a line of blank tape.',
    name:'My name is Mara Venn. The voice on the ferry tape is Eli, my brother. He called the station before the fog rolled in. The official register says he never called.',
    clock:'The receiver clock ran fast that night. Use the maintenance correction in dispatch. The vault sorted the reels by their true time. Find his reel before the spool turns.',
    exit:'Listen past the weather report. Three strips. Put them back in the order he sent them. I want somebody else to hear it this time.'
  };
  return {fresh,action,channels,reels,strips,keys,drift,starts,testimony};
})();

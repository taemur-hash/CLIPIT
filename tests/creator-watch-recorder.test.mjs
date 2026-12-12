import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const script = fs.readFileSync(new URL('../record.js',import.meta.url),'utf8');
function fixture({wrongTab=false, audio=true, deny=false, silent=false} = {}) {
  class El {
    events = {}; classList = {toggle(){}};
    addEventListener(name, fn) { this.events[name]=fn; }
    fire(name) { return this.events[name]?.(); }
    removeAttribute(name) { delete this[name]; }
  }
  class Track extends El {
    stop() { this.stopped=true; }
    getCaptureHandle() {return {handle:wrongTab?'other':'test-id',origin:'https://clipit.test'};}
    getSettings() {return {width:1920,height:1080,frameRate:60};}
  }
  let recorder, config, request;
  class Recorder {
    static isTypeSupported() {return true;}
    constructor(stream, options) {this.mimeType=options.mimeType;recorder=this;}
    start() {this.state='recording';}
    stop() {
      this.state='inactive';
      this.ondataavailable({data:new Blob(['last frame'],{type:'video/webm'})});
      this.onstop();
    }
  }
  const track=new Track(), audioTrack=new Track();
  const stream={getVideoTracks:()=>[track],getAudioTracks:()=>audio?[audioTrack]:[],getTracks:()=>audio?[track,audioTrack]:[track]};
  const els=Object.fromEntries('file video fullscreen start stop save silent status sourceInfo'.split(' ').map(n=>[n,new El()]));
  Object.assign(els.video,{videoWidth:3840,videoHeight:2160,load(){},play:async()=>{},async requestFullscreen(){this.expanded=true;}});
  els.silent.checked=silent;
  vm.runInNewContext(script,{document:{getElementById:id=>els[id]},window:new El(),location:{origin:'https://clipit.test'},
    URL:{createObjectURL:()=> 'blob:local',revokeObjectURL(){}}, crypto:{randomUUID:()=> 'test-id'},Blob, MediaStreamTrack: Track,MediaRecorder:Recorder,
    navigator:{mediaDevices:{setCaptureHandleConfig:c=>config=c,async getDisplayMedia(r) {request=r;if(deny){const e=new Error();e.name='NotAllowedError';throw e;}return stream;}}}
  });
  els.file.files=[new Blob()];els.file.fire('change');els.video.fire('loadedmetadata');
  return {els,track,audioTrack,config,get recorder(){return recorder;},get request(){return request;}};
}
test('verified tab captures video with tab audio, reports actual resolution, and saves on stop',async()=>{
  const f=fixture();
  await f.els.start.fire('click');
  assert.equal(f.request.video.width.ideal,3840);
  assert.equal(f.config.permittedOrigins[0],'https://clipit.test');
  assert.match(f.els.status.textContent,/1920 × 1080.*tab audio/);
  await f.els.fullscreen.fire('click');assert.equal(f.els.video.expanded,true);
  f.els.stop.fire('click');
  assert.equal(f.els.save.hidden,false);
  assert.match(f.els.save.download,/\.webm$/);
  assert.equal(f.track.stopped,true);assert.equal(f.audioTrack.stopped,true);
});
test('wrong tab and unshared audio cannot start recording',async()=>{
  for(const opts of [{wrongTab:true},{audio:false}]){
    const f=fixture(opts); await f.els.start.fire('click');
    assert.equal(f.recorder,undefined);assert.equal(f.track.stopped,true);
    assert.match(f.els.status.textContent,/Select this CLIPIT|No tab audio/);
    assert.equal(f.els.start.disabled,false);
  }
});
test('picker cancel can retry, and Chrome stop sharing saves an explicitly silent clip',async()=>{
  const cancelled=fixture({deny:true});await cancelled.els.start.fire('click');
  assert.match(cancelled.els.status.textContent,/wasn’t started/);
  assert.equal(cancelled.els.start.disabled,false);
  const f=fixture({audio:false,silent:true});await f.els.start.fire('click');
  assert.match(f.els.status.textContent,/no audio/);
  f.track.fire('ended'); assert.equal(f.els.save.hidden,false);
});
test('page entry points are separate and the offline asset list includes the recorder',()=>{
  const read=name=>fs.readFileSync(new URL('../'+name,import.meta.url),'utf8');
  assert.match(read('index.html'),/creatorWatch[\s\S]*?href="\.\/record\.html"/);
  const watch=read('creator-watch.js');
  assert.match(watch,/Watch full size in CLIPIT[\s\S]*?watch\.html\?v=/);
  assert.match(watch,/Record video['"][\s\S]*?capture\.href = ['"]\.\/record\.html['"][\s\S]*?actions\.append\(open,importFile,capture\)/);
  assert.match(read('watch.html'),/www\.youtube\.com\/embed\//);
  assert.doesNotMatch(read('watch.html'),/record\.js|getDisplayMedia/);
  assert.match(read('sw.js'),/record\.html.*record\.js/);
});

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const window={};
vm.runInNewContext(readFileSync(new URL('../director.js',import.meta.url),'utf8'),{window});
const u=window.ClipitDirectorUtils;
const rows=[
  {id:'abcdefghijk',title:'First source',creator:'A',published:'2026-12-05',viewCount:0},
  {id:'lmnopqrstuv',title:'Second source',creator:'B',published:'2026-12-04',viewCount:null},
  {id:'12345678901',title:'Third source',creator:'C',published:'2026-12-03',viewCount:20},
  {id:'12345678902',title:'Fourth source',creator:'A',published:'2026-12-02',viewCount:40}
];
const ideas=u.makeIdeas(rows);
assert.equal(ideas.length,3);
assert.equal(new Set(ideas.map(i=>i.source.id)).size,3);
assert.equal(ideas[0].source.viewCount,0);
assert.equal(ideas[1].source.viewCount,null);
assert.equal(u.makeIdeas([rows[0],rows[0]]).length,3);
assert.equal(new Set(u.makeIdeas([rows[0]]).map(i=>i.title)).size,3);
assert.equal(u.makeIdeas([{id:'invalid'}]).length,0);
assert.equal(u.makeIdeas([]).length,0);
assert.equal(ideas[0].source.url,'https://www.youtube.com/watch?v=abcdefghijk');
assert.equal(u.makePlan(ideas[0].title,ideas[0].source,ideas[0]).shots[0].note,ideas[0].hook);
assert.equal(u.makePlan('Manual topic',null).reference,null);
assert.throws(()=>u.makePlan('',null));
console.log('PASS Director idea generation and storyboard handoff');

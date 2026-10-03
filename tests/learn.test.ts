import test from 'node:test';
import assert from 'node:assert/strict';
import { sequences } from '../src/learnSequences.ts';
import { motionReferences } from '../src/learnReferences.ts';
import { media } from '../src/learnMedia.ts';
test('all twelve course sequences retain their full step counts and assessment/stretch references',()=>{
 assert.equal(new Set(sequences.map(s=>s.id)).size,12);
 assert.deepEqual(sequences.map(s=>s.steps.length),[14,14,14,19,15,12,29,15,16,17,15,15]);
 for(const s of sequences){
  assert.ok(s.assessments.length && s.stretches.length);
  for(const step of s.steps) assert.ok(step.technique && step.instruction, s.id);
  for(const id of [...s.assessments,...s.stretches]){
   assert.ok(media[id],`${s.id}: missing ${id}`);
   assert.equal(new URL(media[id].url).protocol,'https:');
   assert.ok(media[id].author && media[id].title);
  }
 }
});

test('every demonstration embeds and every assessment has sourced mobility guidance',()=>{
 for(const item of Object.values(media)){
  assert.ok(item.embed);
  assert.ok(['www.youtube-nocookie.com','videopress.com'].includes(new URL(item.embed).hostname));
 }
 for(const seq of sequences) for(const id of seq.assessments){
  const ref=motionReferences[id];
  assert.ok(ref && ref.ideal && ref.hypo && ref.hyper && ref.setup,id);
  assert.equal(new URL(ref.source).protocol,'https:');
 }
});

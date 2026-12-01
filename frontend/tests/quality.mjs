import { test } from 'node:test';
import assert from 'node:assert/strict';
await import('../../desktop/UaiSuporte.App/Viewer/quality.js');
const { create } = globalThis.UaiQuality;
test('adaptation uses hysteresis; stale RTT is not presented as current', () => {
  let time = 0; const applied = [];
  const q = create({ apply: p => applied.push(p.label), now: () => time });
  assert.match(q.status(), /sem medição/);
  q.sample(NaN); q.sample(-1); assert.match(q.status(), /sem medição/);
  q.sample(50);
  q.sample(400); assert.equal(applied.length, 0);
  q.sample(400); assert.deepEqual(applied, ['Equilibrada']);
  for (let i=0;i<3;i++) q.sample(50);
  assert.equal(applied.length, 1, 'must not oscillate immediately');
  time = 21000; q.sample(50); assert.deepEqual(applied, ['Equilibrada', 'Nitidez']);
  time = 47000; assert.match(q.status(), /sem medição recente/);
});
test('native capture starts sharp and reduces bandwidth in steps', () => {
  let time=0;
  const q=create({apply:()=>{},now:()=>time});
  assert.deepEqual(q.profile,{label:'Nitidez', jpeg:88, scale:1024, interval:33});
  for(const label of ['Equilibrada','Fluidez','Economia']){
    q.sample(50,70000);q.sample(50,70000);
    assert.equal(q.profile.label,label);
    time+=21000;
  }
});

test('render backlog reduces capture size before reducing cadence on a responsive link',()=>{
 let time=0;const q=create({apply:()=>{},now:()=>time});
 assert.equal(q.profile.scale,1024);q.sample(55,0,12);q.sample(55,0,12);
 assert.equal(q.profile.scale,768);assert.equal(q.profile.interval,33);
 time=21000;q.sample(55,0,12);q.sample(55,0,12);
 assert.equal(q.profile.interval,80);
});

test('a stable high-latency link tolerates its baseline and adapts to a later spike', () => {
  let time = 0;
  const q = create({apply: () => {}, now: () => time});
  for (const rtt of [310, 320, 312]) q.sample(rtt);
  assert.equal(q.profile.label, 'Nitidez');
  time = 21000;
  q.sample(580); q.sample(590);
  assert.equal(q.profile.label, 'Equilibrada');
  time = 42000;
  for (const rtt of [320, 312, 315]) q.sample(rtt);
  assert.equal(q.profile.label, 'Nitidez');
});

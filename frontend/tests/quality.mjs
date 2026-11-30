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
  q.sample(400); assert.deepEqual(applied, ['Economia']);
  for (let i=0;i<3;i++) q.sample(50);
  assert.equal(applied.length, 1, 'must not oscillate immediately');
  time = 21000; q.sample(50); assert.deepEqual(applied, ['Economia', 'Equilibrada']);
  time = 47000; assert.match(q.status(), /sem medição recente/);
});
test('manual profile is bounded and queue congestion reduces automatic quality', () => {
  const q = create({ apply: () => {} });
  q.sample(10, 70000); q.sample(10, 70000); assert.equal(q.profile.jpeg, 30);
  q.select('clarity'); q.sample(1000); q.sample(1000); assert.equal(q.profile.jpeg, 75);
  assert.throws(() => q.select('unbounded'));
  q.select('auto'); q.sample(10, 0, 10); q.sample(10, 0, 10);
  assert.equal(q.profile.jpeg, 50, 'cooldown still applies after manual change');
});
test('fluid profile and healthy automatic path use bounded shorter capture intervals',()=>{
 let time=0;const q=create({apply:()=>{},now:()=>time});assert.equal(q.profile.interval,50);
 for(let i=0;i<3;i++)q.sample(40,0,0);assert.equal(q.profile.interval,33);
 time=21000;q.sample(500);q.sample(500);assert.equal(q.profile.interval,200);
 q.select('fluid');assert.equal(q.profile.interval,33);assert.equal(q.profile.jpeg,45);
 q.sample(1000);assert.equal(q.profile.interval,33,'explicit profile remains explicit');
 for(const p of Object.values(globalThis.UaiQuality.profiles)){assert(p.interval>=20&&p.interval<=5000);assert(p.jpeg>0&&p.jpeg<=100);}
});

test('render backlog reduces capture size before reducing cadence on a responsive link',()=>{
 let time=0;const q=create({apply:()=>{},now:()=>time});
 q.sample(55,0,12);q.sample(55,0,12);
 assert.equal(q.profile.scale,768);assert.equal(q.profile.interval,33);
 time=21000;q.sample(55,0,12);q.sample(55,0,12);
 assert.equal(q.profile.interval,200);
});

test('a stable high-latency link tolerates its baseline and adapts to a later spike', () => {
  let time = 0;
  const q = create({apply: () => {}, now: () => time});
  for (const rtt of [310, 320, 312]) q.sample(rtt);
  assert.equal(q.profile.label, 'Fluidez');
  time = 21000;
  q.sample(580); q.sample(590);
  assert.equal(q.profile.label, 'Economia');
  time = 42000;
  for (const rtt of [320, 312, 315]) q.sample(rtt);
  assert.equal(q.profile.label, 'Equilibrada');
});

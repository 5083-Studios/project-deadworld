import assert from 'node:assert/strict';
import { skyAt } from '../src/simulation/sky.js';

const moon=(date,lat=45.5017,lon=-73.5673)=>skyAt(lat,lon,new Date(date)).moon;
for(const [date,phase] of [
  ['1989-01-07T19:22:00Z',0],['1989-01-14T13:58:00Z',.25],
  ['1989-01-21T21:34:00Z',.5],['1989-01-30T02:02:00Z',.75]
]){
  const m=moon(date), delta=Math.abs(m.phase-phase);
  assert.ok(Math.min(delta,1-delta)<.01,date+' phase');
  assert.ok(Math.abs(m.illuminatedFraction-(1-Math.cos(phase*2*Math.PI))/2)<.025,date+' illumination');
}
const start=moon('1989-01-01T21:00:00Z');
assert.ok(start.phase>.75 && start.illuminatedFraction<.5);
assert.notDeepEqual(start.direction,moon('1989-01-01T22:00:00Z').direction);
assert.notDeepEqual(start.direction,moon('1989-01-01T21:00:00Z',-45,100).direction);
for(const date of ['1989-01-01','1989-12-31','1990-01-01','1992-02-29','2000-02-29','2100-01-01']){
  for(const lat of [-90,-45,0,45,90]) for(const lon of [-180,0,180]){
    const m=moon(date,lat,lon);
    assert.ok(Math.abs(Math.hypot(...m.direction)-1)<1e-10);
    assert.ok(Math.abs(Math.hypot(...m.apparent)-1)<1e-8);
    assert.ok(m.distanceKm>345000 && m.distanceKm<420000);
    assert.ok(m.angularRadius>.004 && m.angularRadius<.0051);
    assert.ok(m.illuminatedFraction>=0 && m.illuminatedFraction<=1);
    assert.ok(m.moonlight>=0 && m.moonlight<2);
    assert.ok(m.color.every(x=>Number.isFinite(x)&&x>=0&&x<=1));
    assert.ok(Number.isFinite(m.verticalScale));
  }
}
assert.deepEqual(start,moon('1989-01-01T21:00:00Z'));
console.log('Lunar numerical regression checks passed');

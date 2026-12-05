import { moonAt } from './moon.js';

const rad = Math.PI / 180;

const daysFromJ2000 = date => date.getTime() / 86400000 - 10957.5;
const dot = (a,b) => a.reduce((v,x,i) => v+x*b[i],0);
const localVector = (v,basis) => [
  dot(v,[basis[0],basis[3],basis[6]]),
  dot(v,[basis[1],basis[4],basis[7]]),
  dot(v,[basis[2],basis[5],basis[8]])
];
// Solve Bennett's apparent-altitude refraction law at standard sea-level conditions.
function apparentAltitude(geometric) {
  const degrees = geometric / rad;
  if (degrees < -2 || degrees > 89.9) return geometric;
  let apparent = degrees + 0.5;
  for (let i = 0; i < 7; i++) {
    const safe = Math.max(-1, apparent);
    const refraction = 1 / (60 * Math.tan((safe + 7.31 / (safe + 4.4)) * rad));
    apparent = degrees + Math.max(0, refraction);
  }
  return apparent * rad;
}
export function skyAt(lat, lon, date) {
  // US Naval Observatory approximate solar coordinates and mean sidereal time.
  const d = daysFromJ2000(date), t = d / 36525;
  const lst = ((280.46061837 + 360.98564736629*d + .000387933*t*t - t*t*t/38710000 + lon) % 360)*rad;
  const c = Math.cos(lst), s = Math.sin(lst), p = Math.sin(lat*rad), q = Math.cos(lat*rad);
  const eqToLocal = [-s,q*c,p*c, c,q*s,p*s, 0,p,-q];
  const anomaly = ((357.529+.98560028*d)%360)*rad;
  const ecliptic = ((280.459+.98564736*d+1.915*Math.sin(anomaly)+.020*Math.sin(2*anomaly))%360)*rad;
  const obliquity = (23.439-.00000036*d)*rad;
  const sun = localVector([Math.cos(ecliptic),Math.cos(obliquity)*Math.sin(ecliptic),Math.sin(obliquity)*Math.sin(ecliptic)],eqToLocal);
  // IAU 1976 precession of J2000 catalog unit vectors to the simulated epoch.
  const zeta=(2306.2181*t+.30188*t*t+.017998*t*t*t)*rad/3600;
  const z=(2306.2181*t+1.09468*t*t+.018203*t*t*t)*rad/3600;
  const theta=(2004.3109*t-.42665*t*t-.041833*t*t*t)*rad/3600;
  const precess = ([x,y,w]) => {
    const a = x*Math.cos(zeta)-y*Math.sin(zeta), b=x*Math.sin(zeta)+y*Math.cos(zeta);
    const h = Math.cos(theta)*a - Math.sin(theta)*w;
    return localVector([h*Math.cos(z)-b*Math.sin(z),h*Math.sin(z)+b*Math.cos(z),Math.sin(theta)*a+Math.cos(theta)*w], eqToLocal);
  };
  const altitude = Math.asin(Math.max(-1,Math.min(1,sun[1])));
  const radius = .2666 * rad;
  const top = apparentAltitude(altitude + radius), bottom = apparentAltitude(altitude - radius);
  const apparent = (top + bottom) / 2;
  const scale = Math.cos(apparent) / Math.max(1e-12,Math.cos(altitude));
  const apparentSun = [sun[0]*scale, Math.sin(apparent), sun[2]*scale];
  // Scaling the vertical chord near the horizon reproduces differential refraction across the disk.
  const verticalScale = 1 + (2*radius/(top-bottom)-1)*Math.pow(Math.cos(altitude),2);
  const moon=moonAt(d,v=>localVector(v,eqToLocal),sun,ecliptic,obliquity,apparentAltitude);
  return {sun, apparentSun, verticalScale, moon, stars:[...precess([1,0,0]),...precess([0,1,0]),...precess([0,0,1])]};
}

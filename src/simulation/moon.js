// Low-precision lunar ephemeris: Paul Schlyter, https://www.stjarnhimlen.se/comp/ppcomp.html
// Earth equatorial radii; radians internally; equinox of date.
export function moonAt(daysJ2000, toLocal, sun, sunLongitude, obliquity, refract) {
  const rad = Math.PI / 180, d = daysJ2000 + 1.5;
  const sin = Math.sin, cos = Math.cos;
  const clamp = x => Math.max(-1, Math.min(1,x));
  const dot = (a,b) => a.reduce((sum,x,i)=>sum+x*b[i],0);
  const norm = v => Math.hypot(...v);
  const unit = v => {const n=norm(v);return v.map(x=>x/n);};
  const angle = x => ((x%360+360)%360)*rad;
  const N=angle(125.1228-.0529538083*d), i=5.1454*rad;
  const w=angle(318.0634+.1643573223*d), M=angle(115.3654+13.0649929509*d);
  const Ms=angle(356.0470+.9856002585*d), ws=angle(282.9404+.0000470935*d);
  const a=60.2666, e=.0549;
  let E=M;
  for(let j=0;j<5;j++) E-=(E-e*sin(E)-M)/(1-e*cos(E));
  const x=a*(cos(E)-e), y=a*Math.sqrt(1-e*e)*sin(E);
  let distance=Math.hypot(x,y), v=Math.atan2(y,x)+w;
  const ex=cos(N)*cos(v)-sin(N)*sin(v)*cos(i);
  const ey=sin(N)*cos(v)+cos(N)*sin(v)*cos(i);
  let longitude=Math.atan2(ey,ex), latitude=Math.asin(sin(v)*sin(i));
  const L=M+w+N, D=L-Ms-ws, F=L-N;
  longitude+=rad*(-1.274*sin(M-2*D)+.658*sin(2*D)-.186*sin(Ms)
    -.059*sin(2*M-2*D)-.057*sin(M-2*D+Ms)+.053*sin(M+2*D)
    +.046*sin(2*D-Ms)+.041*sin(M-Ms)-.035*sin(D)-.031*sin(M+Ms)
    -.015*sin(2*F-2*D)+.011*sin(M-4*D));
  latitude+=rad*(-.173*sin(F-2*D)-.055*sin(M-F-2*D)-.046*sin(M+F-2*D)
    +.033*sin(F+2*D)+.017*sin(2*M+F));
  distance+=-.58*cos(M-2*D)-.46*cos(2*D);
  const ec=[cos(latitude)*cos(longitude),cos(latitude)*sin(longitude),sin(latitude)];
  const eq=[ec[0],ec[1]*cos(obliquity)-ec[2]*sin(obliquity),
    ec[1]*sin(obliquity)+ec[2]*cos(obliquity)];
  const geo=toLocal(eq).map(x=>x*distance);
  // Spherical sea-level observer: subtract the observer before normalizing.
  const topo=[geo[0],geo[1]-1,geo[2]];
  const distanceKm=norm(topo)*6378.137, direction=unit(topo);
  const altitude=Math.asin(clamp(direction[1]));
  const angularRadius=Math.asin(1737.4/distanceKm);
  const top=refract(altitude+angularRadius), bottom=refract(altitude-angularRadius);
  const apparentAltitude=(top+bottom)/2;
  const scale=cos(apparentAltitude)/Math.max(1e-12,cos(altitude));
  const apparent=[direction[0]*scale,sin(apparentAltitude),direction[2]*scale];
  const verticalScale=1+(2*angularRadius/Math.max(1e-9,top-bottom)-1)*cos(altitude)**2;
  // Light points FROM the Moon TO the Sun; solar distance approximately 1 AU.
  const light=unit(sun.map((x,i)=>x*23455-geo[i]));
  const phaseCos=clamp(-dot(direction,light));
  const illuminatedFraction=(1+phaseCos)/2;
  const phaseAngle=Math.acos(phaseCos)/rad;
  const phase=(longitude-sunLongitude+4*Math.PI)%(2*Math.PI)/(2*Math.PI);
  // Clear standard atmosphere, relative RGB transmission (not calibrated HDR).
  const elevation=Math.max(0,apparentAltitude/rad);
  const airmass=1/(sin(elevation*rad)+.50572*(elevation+6.07995)**-1.6364);
  const color=[.86,.84,.79].map((c,i)=>c*Math.exp(-[.09,.16,.28][i]*airmass));
  const visible=Math.max(0,Math.min(1,(apparentAltitude+angularRadius)/(2*angularRadius)));
  const phaseFlux=10**(-.4*(.026*phaseAngle+4e-9*phaseAngle**4));
  const moonlight=visible*phaseFlux*(384400/distanceKm)**2*Math.exp(-.16*airmass)*Math.max(0,sin(apparentAltitude));
  return {direction,apparent,altitude,apparentAltitude,angularRadius,verticalScale,
    distanceKm,phase,illuminatedFraction,light,color,moonlight,
    azimuth:(Math.atan2(direction[0],-direction[2])+2*Math.PI)%(2*Math.PI)};
}

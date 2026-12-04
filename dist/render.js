(() => {
  "use strict";
  const rad = Math.PI / 180;
  const earthRadius = 6371000;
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
  function skyAt(lat, lon, date) {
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
    return {sun, apparentSun, verticalScale, stars:[...precess([1,0,0]),...precess([0,1,0]),...precess([0,0,1])]};
  }
  const landVert = `
    attribute vec2 aPos;
    uniform mat3 uRotation;
    uniform vec4 uFrustum;
    varying highp vec3 vRay;
    void main(){
      gl_Position = vec4(aPos, 0., 1.);
      vRay = uRotation * vec3((aPos + uFrustum.zw) / uFrustum.xy, -1.);
    }`;
  const landFrag = `
    precision highp float;
    varying vec3 vRay;
    uniform vec3 uSun;
    uniform vec3 uApparentSun;
    uniform float uVerticalScale;
    uniform vec2 uOffset;
    uniform float uHeight;
    uniform sampler2D uSoil;
    const float R = 6371000.;
    void main(){
      vec3 ray = normalize(vRay);
      float elevation=uSun.y;
      float day=smoothstep(-.13,.16,elevation);
      float twilight=(.03*smoothstep(-.309,-.105,elevation)+.97*smoothstep(-.105,-.012,elevation))*(1.-smoothstep(.01,.30,elevation));
      float glow=max(0.,dot(ray,uSun));
      float facing=pow(glow,4.);
      vec3 zenith=mix(vec3(.008,.014,.036),vec3(.105,.346,.60),day);
      zenith+=vec3(.085,.039,.075)*twilight;
      vec3 horizon=mix(vec3(.042,.057,.086),vec3(.736,.821,.849),day);
      horizon=mix(horizon,vec3(.93,.571,.355),twilight*(.38+.56*facing));
      float air=exp(-max(0.,ray.y)*3.5);
      vec3 sky=mix(zenith,horizon,air);
      float b=(R+uHeight)*ray.y;
      float h=uHeight*(2.*R+uHeight);
      float disc=b*b-h;
      if(b<0. && disc>=0.){
        float distance=h/(-b+sqrt(disc));
        vec2 pos=vec2(ray.x,-ray.z)*distance+uOffset;
        vec3 dirt=texture2D(uSoil,pos/4.).rgb;
        float sunlit=smoothstep(-.09,.26,elevation);
        vec3 light=mix(vec3(.108,.133,.17),vec3(1.04,1.03,1.),sunlit);
        light+=vec3(.27,.085,.015)*twilight;
        vec3 soil=dirt*light;
        float haze=(1.-exp(-distance*.00017))*.81;
        gl_FragColor=vec4(mix(soil,horizon,haze),1.);
      }else{
        sky+=vec3(.28,.19,.085)*pow(glow,24.)*smoothstep(-.13,.03,elevation);
        sky+=vec3(.29,.21,.10)*pow(glow,220.)*smoothstep(-.035,.04,elevation);
        vec3 delta=ray-uApparentSun;
        delta.y*=uVerticalScale;
        float sep=length(delta);
        float solar=1.-smoothstep(.00415,.00515,sep);
        sky=mix(sky,mix(vec3(1.,.63,.23),vec3(1.,.98,.86),smoothstep(-.006,.17,elevation)),solar);
        gl_FragColor=vec4(sky,1.);
      }
    }`;
  const starVert=`
    attribute vec3 aDirection;
    attribute vec2 aPhotometry;
    uniform mat3 uCatalog;
    uniform mat3 uView;
    uniform mat4 uProjection;
    uniform float uIntensity;
    uniform float uPixelScale;
    varying lowp vec4 vColor;
    void main(){
      vec3 direction=uCatalog*aDirection;
      vec3 eye=uView*direction;
      gl_Position=uProjection*vec4(eye,0.);
      gl_Position.z=0.;
      if(direction.y<0. || eye.z>=0.) gl_Position=vec4(2.,2.,0.,1.);
      float magnitude=aPhotometry.x;
      float nominal=clamp((2.7-.30*magnitude)*uPixelScale,1.2,7.);
      // A wider footprint keeps faint stars visible between pixel centres during head motion.
      gl_PointSize=max(2.4,nominal);
      vec3 color=mix(vec3(.69,.80,1.),vec3(1.,.82,.65),smoothstep(-.16,1.5,aPhotometry.y));
      float alpha=clamp(1.15-.145*magnitude,.12,1.)*smoothstep(0.,.15,direction.y)*uIntensity;
      vColor=vec4(color,alpha*nominal*nominal/(gl_PointSize*gl_PointSize));
    }`;
  const starFrag=`
    precision mediump float;
    varying vec4 vColor;
    void main(){float r=length(gl_PointCoord-.5); gl_FragColor=vec4(vColor.rgb,vColor.a*(1.-smoothstep(.1,.5,r)));}`;
  function program(gl, vs, fs) {
    const p=gl.createProgram();
    for (const [type,src] of [[gl.VERTEX_SHADER,vs],[gl.FRAGMENT_SHADER,fs]]) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader,src); gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(p,shader); gl.deleteShader(shader);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p,gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const result={p};
    for(const [kind,count] of [['uniform',gl.ACTIVE_UNIFORMS],['attrib',gl.ACTIVE_ATTRIBUTES]]){
      for(let i=0;i<gl.getProgramParameter(p,count);i++){
        const name=(kind==='uniform'?gl.getActiveUniform(p,i):gl.getActiveAttrib(p,i)).name;
        result[name]=kind==='uniform'?gl.getUniformLocation(p,name):gl.getAttribLocation(p,name);
      }
    }
    return result;
  }
  window.earthwalkSkyAt = skyAt;
  window.createRenderer = function(gl){
    const land=program(gl,landVert,landFrag),stars=program(gl,starVert,starFrag);
    const triangle=gl.createBuffer(), catalog=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,triangle);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const texture=gl.createTexture(), aniso=gl.getExtension('EXT_texture_filter_anisotropic');
    gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,1,1,0,gl.RGB,gl.UNSIGNED_BYTE,new Uint8Array([134,104,79]));
    const img=new Image();
    img.onload=()=>{
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,img);
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
      if(aniso) gl.texParameterf(gl.TEXTURE_2D,aniso.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(4,gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
    };
    img.src='./soil.jpg';
    let count=0;
    fetch('./stars.bin').then(response=>{if(!response.ok) throw new Error('Star catalog unavailable');return response.arrayBuffer();}).then(bytes=>{
      gl.bindBuffer(gl.ARRAY_BUFFER,catalog);gl.bufferData(gl.ARRAY_BUFFER,bytes,gl.STATIC_DRAW);count=bytes.byteLength/20;
    }).catch(console.error);
    return function render({projection,transform,lat,lon,date,east,north,height}){
      const sky=skyAt(lat,lon,date);
      const m=transform;
      gl.disable(gl.DEPTH_TEST);gl.disable(gl.CULL_FACE);gl.disable(gl.BLEND);
      gl.useProgram(land.p);
      gl.uniformMatrix3fv(land.uRotation,false,[m[0],m[1],m[2],m[4],m[5],m[6],m[8],m[9],m[10]]);
      gl.uniform4f(land.uFrustum,projection[0],projection[5],projection[8],projection[9]);
      gl.uniform3fv(land.uSun,sky.sun);
      gl.uniform3fv(land.uApparentSun,sky.apparentSun);
      gl.uniform1f(land.uVerticalScale,sky.verticalScale);
      gl.uniform1f(land.uHeight,Math.max(.01,height));
      gl.uniform2f(land.uOffset,east%4,north%4);
      gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.uniform1i(land.uSoil,0);
      gl.bindBuffer(gl.ARRAY_BUFFER,triangle);
      gl.enableVertexAttribArray(land.aPos);gl.vertexAttribPointer(land.aPos,2,gl.FLOAT,false,0,0);
      gl.drawArrays(gl.TRIANGLES,0,3);gl.disableVertexAttribArray(land.aPos);
      if(!count || sky.sun[1]>.005) return;
      gl.useProgram(stars.p);
      gl.uniformMatrix3fv(stars.uCatalog,false,sky.stars);
      gl.uniformMatrix3fv(stars.uView,false,[m[0],m[4],m[8],m[1],m[5],m[9],m[2],m[6],m[10]]);
      gl.uniformMatrix4fv(stars.uProjection,false,projection);
      gl.uniform1f(stars.uIntensity,Math.min(1,Math.max(0,-sky.sun[1]/.23)));
      gl.uniform1f(stars.uPixelScale,Math.max(.9,Math.min(1.8,gl.drawingBufferHeight/850)));
      gl.bindBuffer(gl.ARRAY_BUFFER,catalog);
      gl.enableVertexAttribArray(stars.aDirection);gl.vertexAttribPointer(stars.aDirection,3,gl.FLOAT,false,20,0);
      gl.enableVertexAttribArray(stars.aPhotometry);gl.vertexAttribPointer(stars.aPhotometry,2,gl.FLOAT,false,20,12);
      gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE);
      gl.drawArrays(gl.POINTS,0,count);
      gl.disableVertexAttribArray(stars.aDirection);gl.disableVertexAttribArray(stars.aPhotometry);gl.disable(gl.BLEND);
    };
  };
})();

// Issue #23: the temporary track is local-only and must not be committed.
const bundledSource=new URL('../../assets/audio/menu-theme.mp3',import.meta.url).href;
const preferenceKey='deadworld.menu-audio.v1';
export function initializeMenuAudio({
  audio, mute, volume, status, gestures,
  storage, source=bundledSource,
  now=()=>Date.now(), schedule=setInterval, cancel=clearInterval
}) {
  let active=true, generation=0, pending=false, timer=null, unavailable=false;
  let level=.5, muted=false;
  try {
    const saved=JSON.parse(storage()?.getItem(preferenceKey)??'null');
    if(saved && Number.isFinite(saved.volume))level=Math.max(0,Math.min(1,saved.volume));
    muted=saved?.muted===true;
  } catch {}
  function save() {
    try {storage()?.setItem(preferenceKey,JSON.stringify({volume:level,muted}));} catch {}
  }
  function sync() {
    audio.volume=level;
    volume.value=String(Math.round(level*100));
    mute.setAttribute('aria-pressed',String(muted));
    mute.setAttribute('aria-label',muted?'Unmute music':'Mute music');
    mute.title=muted?'Unmute music':'Mute music';
  }
  function invalidate() {generation++;pending=false;}
  function tryPlay() {
    if(!active||muted||unavailable||!audio.src||pending||!audio.paused)return;
    const token=generation;
    pending=true;
    Promise.resolve(audio.play()).then(()=>{
      if(token!==generation||!active)return;
      pending=false;status.textContent='Menu music playing';
    },error=>{
      if(token!==generation||!active)return;
      pending=false;
      if(error?.name==='NotAllowedError')status.textContent='Click or press a key to enable music.';
      else if(error?.name!=='AbortError'){unavailable=true;status.textContent='Menu soundtrack unavailable.';}
    });
  }
  function releaseSource() {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
  }
  audio.loop=true;
  audio.preload='auto';
  sync();
  if(source)audio.src=source;
  status.textContent=source?(muted?'Menu music muted':'Menu music ready'):'Menu soundtrack unavailable.';
  mute.onclick=()=>{
    if(!active)return;
    muted=!muted;sync();save();
    if(muted){invalidate();audio.pause();status.textContent='Menu music muted';}
    else {status.textContent=unavailable||!audio.src?'Menu soundtrack unavailable.':'Menu music ready';tryPlay();}
  };
  volume.oninput=()=>{
    if(!active)return;
    level=Math.max(0,Math.min(1,Number(volume.value)/100));sync();save();
  };
  const onError=()=>{
    if(active&&audio.src){unavailable=true;invalidate();status.textContent='Menu soundtrack unavailable.';}
  };
  audio.addEventListener('error',onError);
  for(const event of ['click','keydown'])gestures.addEventListener(event,tryPlay);
  tryPlay();
  function finish() {
    if(timer!==null){cancel(timer);timer=null;}
    releaseSource();
  }
  function stop() {
    if(!active)return;
    active=false;invalidate();
    for(const event of ['click','keydown'])gestures.removeEventListener(event,tryPlay);
    audio.removeEventListener('error',onError);
    mute.onclick=volume.oninput=null;
    if(audio.paused||muted||audio.volume===0){finish();return;}
    const started=now(), initial=audio.volume;
    // Wall-clock fade, not simulation time. Release all audio resources at zero.
    timer=schedule(()=>{
      const fraction=Math.max(0,Math.min(1,1-(now()-started)/2000));
      audio.volume=initial*fraction;
      if(fraction===0)finish();
    },25);
  }
  return {stop};
}

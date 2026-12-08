// Menu-only playback; see assets/audio/LICENSE.md and placeholder issue #23.
const bundledSource=new URL('../../assets/audio/menu-theme.mp3',import.meta.url).href;
const preferenceKey='deadworld.menu-audio.v1';
const fadeInSeconds=4,fadeOutSeconds=6,repeatGapMs=4000;
const clamp=n=>Math.max(0,Math.min(1,n));
export function initializeMenuAudio({
  audio, mute, volume, status, gestures,
  storage, source=bundledSource,
  now=()=>Date.now(), schedule=setInterval, cancel=clearInterval
}) {
  let active=true,generation=0,pending=false,timer=null,unavailable=false;
  let restartAt=null,stopping=null,level=.5,muted=false;
  try {
    const saved=JSON.parse(storage()?.getItem(preferenceKey)??'null');
    if(saved && Number.isFinite(saved.volume))level=clamp(saved.volume);
    muted=saved?.muted===true;
  } catch {}
  function save() {
    try {storage()?.setItem(preferenceKey,JSON.stringify({volume:level,muted}));} catch {}
  }
  // Fade by media position, so buffering and mute/resume do not advance the envelope.
  function applyVolume() {
    const position=Number.isFinite(audio.currentTime)?audio.currentTime:0;
    const remaining=Number.isFinite(audio.duration)?audio.duration-position:Infinity;
    audio.volume=muted||restartAt!==null?0:level*Math.min(clamp(position/fadeInSeconds),clamp(remaining/fadeOutSeconds));
  }
  function sync() {
    applyVolume();
    volume.value=String(Math.round(level*100));
    mute.setAttribute('aria-pressed',String(muted));
    mute.setAttribute('aria-label',muted?'Unmute music':'Mute music');
    mute.title=muted?'Unmute music':'Mute music';
  }
  function invalidate() {generation++;pending=false;}
  function tryPlay() {
    if(!active||muted||unavailable||restartAt!==null||!audio.src||pending||!audio.paused)return;
    const token=generation;
    pending=true;
    applyVolume();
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
  function finish() {
    if(timer!==null){cancel(timer);timer=null;}
    stopping=null;restartAt=null;
    audio.pause();audio.removeAttribute('src');audio.load();
  }
  function ended() {
    if(!active){finish();return;}
    invalidate();restartAt=now()+repeatGapMs;
    audio.volume=0;
    status.textContent='Menu music interlude';
  }
  function tick() {
    if(stopping) {
      const fraction=clamp(1-(now()-stopping.start)/(fadeOutSeconds*1000));
      audio.volume=stopping.initial*fraction;
      if(fraction===0||audio.ended)finish();
      return;
    }
    if(!active)return;
    if(restartAt!==null) {
      if(now()<restartAt)return;
      restartAt=null;audio.currentTime=0;
      if(!muted)tryPlay();
      return;
    }
    applyVolume();
  }
  audio.loop=false;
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
    level=clamp(Number(volume.value)/100);sync();save();
  };
  const onError=()=>{
    if(active&&audio.src){unavailable=true;invalidate();restartAt=null;status.textContent='Menu soundtrack unavailable.';}
  };
  audio.addEventListener('error',onError);
  audio.addEventListener('ended',ended);
  for(const event of ['click','keydown'])gestures.addEventListener(event,tryPlay);
  timer=schedule(tick,25);
  tryPlay();
  function stop() {
    if(!active)return;
    active=false;invalidate();restartAt=null;
    for(const event of ['click','keydown'])gestures.removeEventListener(event,tryPlay);
    audio.removeEventListener('error',onError);
    audio.removeEventListener('ended',ended);
    mute.onclick=volume.oninput=null;
    if(audio.paused||audio.ended||muted||audio.volume===0){finish();return;}
    // Wall-clock fade after accepted Play; never restart in gameplay.
    stopping={start:now(),initial:audio.volume};
  }
  return {stop};
}

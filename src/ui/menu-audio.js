// Issue #23: only set a bundled source after distribution rights are verified.
// The temporary development MP3 is selected locally; it is never uploaded.
const bundledSource=null;
const preferenceKey='deadworld.menu-audio.v1';
export function initializeMenuAudio({
  audio, choose, file, mute, volume, status, gestures,
  storage, source=bundledSource, urls=URL,
  now=()=>Date.now(), schedule=setInterval, cancel=clearInterval
}) {
  let active=true, objectUrl=null, generation=0, pending=false, timer=null;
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
    mute.textContent=muted?'Unmute music':'Mute music';
  }
  function invalidate() {generation++;pending=false;}
  function tryPlay() {
    if(!active||muted||!audio.src||pending||!audio.paused)return;
    const token=generation;
    pending=true;
    Promise.resolve(audio.play()).then(()=>{
      if(token!==generation||!active)return;
      pending=false;status.textContent='Menu music playing';
    },error=>{
      if(token!==generation||!active)return;
      pending=false;
      status.textContent=error?.name==='NotAllowedError'?
        'Interact with the menu to enable music.':'Unable to play music. Choose another MP3.';
    });
  }
  function releaseSource() {
    audio.pause();
    audio.removeAttribute('src');
    audio.load();
    if(objectUrl){urls.revokeObjectURL(objectUrl);objectUrl=null;}
  }
  audio.loop=true;
  audio.preload='auto';
  sync();
  if(source)audio.src=source;
  status.textContent=source?'Menu music ready':'Choose a local MP3 for this session.';
  choose.onclick=()=>file.click();
  file.onchange=()=>{
    const selected=file.files?.[0];file.value='';
    if(!active||!selected)return;
    invalidate();releaseSource();
    objectUrl=urls.createObjectURL(selected);audio.src=objectUrl;
    status.textContent=muted?'Menu music muted':'Menu music ready';
    tryPlay();
  };
  mute.onclick=()=>{
    if(!active)return;
    muted=!muted;sync();save();
    if(muted){invalidate();audio.pause();status.textContent='Menu music muted';}
    else {status.textContent=audio.src?'Menu music ready':'Choose a local MP3 for this session.';tryPlay();}
  };
  volume.oninput=()=>{
    if(!active)return;
    level=Math.max(0,Math.min(1,Number(volume.value)/100));sync();save();
  };
  const onError=()=>{
    if(active&&audio.src)status.textContent='Unable to play music. Choose another MP3.';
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
    choose.onclick=file.onchange=mute.onclick=volume.oninput=null;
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

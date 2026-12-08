export function createEarthTime(epoch, canDebug) {
  const dayMs = 86400000;
  const minuteMs = 60000;
  const rate = 144;
  let base = epoch, origin = null, currentLongitude = 0, editing = false;
  const field = document.getElementById('day-number');
  const feedback = document.getElementById('day-feedback');
  let paused = false, suspended = false;
  let timeDraft = false;
  const toggle = document.getElementById('clock-toggle');
  const solarForm = document.getElementById('solar-form');
  const solarInput = document.getElementById('solar-input');
  const calendar = new Intl.DateTimeFormat('en-CA', {
    year:'numeric', month:'short', day:'numeric', timeZone:'UTC'
  });
  function start(epoch, timestamp) {
    base = epoch;
    origin = timestamp;
  }
  function begin(timestamp = performance.now(), initialEpoch = base) {
    if(origin !== null || !Number.isFinite(initialEpoch) || !Number.isFinite(new Date(initialEpoch).getTime())) return false;
    base = initialEpoch;
    origin = timestamp;
    return true;
  }
  function now(timestamp = performance.now()) {
    return new Date(origin === null || paused || suspended ? base : base + Math.max(0, timestamp - origin) * rate);
  }
  // Lifecycle suspension is independent of the player's debug pause.
  function suspend(timestamp = performance.now()) {
    if(origin === null || suspended) return false;
    start(now(timestamp).getTime(), timestamp);
    suspended = true;
    return true;
  }
  function resume(timestamp = performance.now()) {
    if(origin === null || !suspended) return false;
    origin = timestamp;
    suspended = false;
    return true;
  }
  function local(date, longitude) {
    const shifted = new Date(date.getTime() + Math.round(longitude * 4 * minuteMs));
    const year = shifted.getUTCFullYear();
    const first = Date.UTC(year, 0, 1);
    const day = 1 + Math.floor((shifted.getTime() - first) / dayMs);
    const maxDay = (Date.UTC(year + 1, 0, 1) - first) / dayMs;
    return {clock:shifted.toISOString().slice(11,19), date:calendar.format(shifted), day, year, maxDay};
  }
  function setDay(value, longitude) {
    if(origin === null || !canDebug() || !Number.isFinite(longitude) || Math.abs(longitude) > 180) return false;
    const timestamp = performance.now();
    const instant = now(timestamp);
    const current = local(instant, longitude);
    if (!Number.isInteger(value) || value < 1 || value > current.maxDay) return false;
    start(instant.getTime() + (value - current.day) * dayMs, timestamp);
    return true;
  }
  function togglePause() {
    if(origin === null || !canDebug()) return false;
    const timestamp = performance.now();
    start(now(timestamp).getTime(), timestamp);
    paused = !paused;
    timeDraft = false;
    toggle.textContent = paused ? 'Resume clock' : 'Pause clock';
    solarForm.hidden = !paused;
    if (paused) solarInput.value = local(now(), currentLongitude).clock.slice(0,5);
    return paused;
  }
  function setSolarTime(value, longitude) {
    if (origin === null || !canDebug() || !paused || !Number.isFinite(longitude) || Math.abs(longitude) > 180 ||
        !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) return false;
    const offset = Math.round(longitude * 4 * minuteMs);
    const shifted = new Date(base + offset);
    const [hours, minutes] = value.split(':').map(Number);
    shifted.setUTCHours(hours, minutes, 0, 0);
    start(shifted.getTime() - offset, performance.now());
    timeDraft = false;
    return true;
  }
  toggle.addEventListener('click', togglePause);
  solarInput.addEventListener('focus', () => {timeDraft = true;});
  solarForm.addEventListener('submit', event => {
    event.preventDefault();
    if (setSolarTime(solarInput.value, currentLongitude)) solarInput.blur();
  });
  function refresh(date, longitude) {
    currentLongitude = longitude;
    const current = local(date, longitude);
    if (paused && !timeDraft) solarInput.value = current.clock.slice(0,5);
    field.max = current.maxDay;
    if (!editing) field.value = current.day;
  }
  field.addEventListener('focus', () => {editing = true;feedback.textContent = '';});
  field.addEventListener('input', () => {editing = true;feedback.textContent = '';});
  document.getElementById('day-form').addEventListener('submit', event => {
    event.preventDefault();
    const value = field.valueAsNumber;
    if (setDay(value, currentLongitude)) {
      editing = false;
      feedback.textContent = 'Day ' + value + ' set.';
      field.blur();
    }
  });
  return Object.freeze({begin, suspend, resume, now, local, setDay, refresh, togglePause, setSolarTime,
    isPaused: () => origin === null || paused || suspended});
}

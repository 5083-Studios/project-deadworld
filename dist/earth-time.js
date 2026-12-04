(() => {
  const dayMs = 86400000;
  const minuteMs = 60000;
  const rate = 144;
  let base, origin, currentLongitude = 0, editing = false;
  const field = document.getElementById('day-number');
  const feedback = document.getElementById('day-feedback');
  let paused = false;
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
  function now(timestamp = performance.now()) {
    return new Date(paused ? base : base + Math.max(0, timestamp - origin) * rate);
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
    const timestamp = performance.now();
    const instant = now(timestamp);
    const current = local(instant, longitude);
    if (!Number.isInteger(value) || value < 1 || value > current.maxDay) return false;
    start(instant.getTime() + (value - current.day) * dayMs, timestamp);
    return true;
  }
  function togglePause() {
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
    if (!paused || !Number.isFinite(longitude) || Math.abs(longitude) > 180 ||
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
  window.earthTime = {start, now, local, setDay, refresh, togglePause, setSolarTime, isPaused: () => paused};
})();

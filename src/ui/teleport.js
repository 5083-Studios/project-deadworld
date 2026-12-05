const form = document.getElementById('teleport');
const input = document.getElementById('target');
const tip = document.getElementById('target-tip');
const number = '([+-]?(?:\\d+(?:\\.\\d*)?|\\.\\d+))';
const pair = new RegExp('^' + number + '\\s*°?\\s*([NS]?)(?:\\s*[,;]\\s*|\\s+)' + number + '\\s*°?\\s*([EW]?)$', 'i');

function coordinate(raw, hemisphere, limit) {
  if (hemisphere && /^[+-]/.test(raw)) {
    const negative = /^[SW]$/i.test(hemisphere);
    if ((raw[0] === '-') !== negative) return NaN;
  }
  const value = Number(raw);
  if (Math.abs(value) > limit) return NaN;
  return hemisphere && /^[SW]$/i.test(hemisphere) ? -Math.abs(value) : value;
}

export function initializeTeleport(debugTeleport) {
form.addEventListener('submit', event => {
  event.preventDefault();
  const match = pair.exec(input.value.trim().replace(/−/g, '-'));
  const lat = match && coordinate(match[1], match[2], 90);
  const lon = match && coordinate(match[3], match[4], 180);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    input.setAttribute('aria-invalid', 'true');
    tip.textContent = 'Enter latitude (−90 to 90), then longitude (−180 to 180).';
    input.focus();
    return;
  }
  if (!debugTeleport(lat, lon)) {
    tip.textContent = 'Teleport rejected by the runtime.';
    return;
  }
  input.removeAttribute('aria-invalid');
  tip.textContent = 'Arrived at ' + lat + '°, ' + lon + '°.';
  input.blur();
});

}

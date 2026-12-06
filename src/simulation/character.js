// Anatomical standing height, in metres from sole to crown.
// This is not tracked headset height or camera eye level.
export function createCharacter({heightMeters = 1.75} = {}) {
  if (!Number.isFinite(heightMeters) || heightMeters <= 0) {
    throw new RangeError('Character heightMeters must be a finite positive number');
  }
  return Object.freeze({heightMeters});
}

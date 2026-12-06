// Standing eye height is an input-owned approximation of anatomical height.
// Preserve the prototype's 1.65 m eye level at the default 1.75 m stature.
const standingEyeRatio = 33 / 35;
const previewEyeHeightMeters = 1.65; // Before Start there is no player character.

export function standingEyeHeightMeters(character) {
  return character === null ? previewEyeHeightMeters : character.heightMeters * standingEyeRatio;
}

// A session's first reliable viewer pose is assumed to be upright. Preserve
// real metre-scale vertical displacement after calibration, not a fixed height.
export function createEyeHeightCalibration() {
  let offset = null;
  function reset() { offset = null; }
  function sample(character, headY, emulatedPosition = false) {
    if (!Number.isFinite(headY)) return null;
    if (offset === null) {
      if (emulatedPosition || character === null) return null;
      offset = standingEyeHeightMeters(character) - headY;
    }
    return offset;
  }
  return {sample, reset};
}

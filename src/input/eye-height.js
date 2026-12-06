// Standing eye height is an input-owned approximation of anatomical height.
// Preserve the prototype's 1.65 m eye level at the default 1.75 m stature.
const standingEyeRatio = 33 / 35;
const previewEyeHeightMeters = 1.65; // Before Start there is no player character.

export function standingEyeHeightMeters(character) {
  return character === null ? previewEyeHeightMeters : character.heightMeters * standingEyeRatio;
}

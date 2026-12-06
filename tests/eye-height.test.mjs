import assert from 'node:assert/strict';
import { createCharacter } from '../src/simulation/character.js';
import { standingEyeHeightMeters } from '../src/input/eye-height.js';

const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9);
close(standingEyeHeightMeters(null), 1.65);
close(standingEyeHeightMeters(createCharacter()), 1.65);
close(standingEyeHeightMeters(createCharacter({heightMeters:1.4})), 1.32);
close(standingEyeHeightMeters(createCharacter({heightMeters:2.1})), 1.98);
const character = createCharacter({heightMeters:1.9});
const originalHeight = character.heightMeters;
assert.ok(standingEyeHeightMeters(character) < originalHeight);
assert.equal(character.heightMeters, originalHeight);
assert.ok(Object.isFrozen(character));
console.log('Eye height checks passed');

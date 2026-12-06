import assert from 'node:assert/strict';
import { createCharacter } from '../src/simulation/character.js';

assert.equal(createCharacter().heightMeters, 1.75);
assert.equal(createCharacter({heightMeters: 1.9}).heightMeters, 1.9);
const character = createCharacter({heightMeters: 1.6});
assert.ok(Object.isFrozen(character));
assert.throws(() => { character.heightMeters = 2; }, TypeError);
assert.equal(character.heightMeters, 1.6);
assert.notEqual(character, createCharacter({heightMeters: 1.6}));
for (const heightMeters of [0, -1, NaN, Infinity, -Infinity, '1.75', null]) {
  assert.throws(() => createCharacter({heightMeters}), RangeError);
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { susScore } from '../Components/services/usability.mjs';

test('SUS reverses even items and returns a score, including a genuine zero', () => {
  assert.equal(susScore([5,1,5,1,5,1,5,1,5,1]), 100);
  assert.equal(susScore([1,5,1,5,1,5,1,5,1,5]), 0);
  assert.equal(susScore(Array(10).fill(3)), 50);
  assert.equal(susScore([4,1,5,1,5,1,5,1,5,1]), 97.5);
});
test('SUS rejects incomplete responses, mixed scales and invalid values', () => {
  for (const invalid of [[], new Array(10), Array(10).fill(0), Array(10).fill(7), Array(10).fill(2.5)]) {
    assert.equal(susScore(invalid), null);
  }
});

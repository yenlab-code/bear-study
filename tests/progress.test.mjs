import test from 'node:test';
import assert from 'node:assert/strict';
import {applyProgress} from '../site/progress.mjs';

const task = {version: 'v1', keys: Array(18).fill('A')};
const start = {kind: 'start', version: 'v1', mode: 'exam', attempt: 'one', previous: null, position: 0};
const answer = (position, letter = 'A', kind = 'first', attempt = 'one') => ({
  kind, attempt, version: 'v1', position, letter
});
const apply = (state, event) => applyProgress(state, event, task);

test('resume after closing and reject conflicting answers or attempts from another device', () => {
  let state = apply(null, start);
  for (let i = 0; i < 7; i++) state = apply(state, answer(i));
  const restored = JSON.parse(JSON.stringify(state));
  assert.equal(restored.answers.length, 7);
  assert.equal(restored.earned, 0);
  assert.equal(apply(restored, answer(6)), restored);
  assert.equal(apply(restored, answer(6, 'B')), null);
  assert.equal(apply(restored, answer(7, 'A', 'first', 'old-attempt')), null);
  assert.equal(apply(restored, answer(8)), null);
  assert.equal(apply(restored, {...answer(7), version: 'v2'}), null);
  assert.equal(apply(restored, answer(7)).answers.length, 8);
});

test('award 3 once, then 2 once after all wrong items have been repeated', () => {
  let state = apply(null, start);
  for (let i = 0; i < 18; i++) {
    state = apply(state, answer(i, i === 3 || i === 6 ? 'C' : 'A'));
  }
  assert.deepEqual(state.wrong, [3, 6]);
  assert.equal(state.earned, 3);
  assert.equal(apply(state, answer(17)), state);
  state = apply(state, answer(0, 'A', 'retry'));
  assert.equal(state.earned, 3);
  state = apply(state, answer(1, 'A', 'retry'));
  assert.equal(state.earned, 5);
  assert.equal(apply(state, answer(1, 'A', 'retry')), state);
  assert.equal(apply(state, answer(2, 'A', 'retry')), null);
  assert.equal(apply(state, {...start, attempt: 'two', previous: 'one', position: 18}), null);
});

test('all correct first pass earns 5 and an unfinished attempt can restart explicitly', () => {
  let state = apply(apply(null, start), answer(0, 'B'));
  const restart = {...start, attempt: 'two', previous: 'one', position: 1};
  assert.equal(apply(state, {...restart, position: 0}), null);
  state = apply(state, restart);
  assert.equal(apply(state, restart), state);
  assert.deepEqual(state.answers, []);
  for (let i = 0; i < 18; i++) state = apply(state, answer(i, 'A', 'first', 'two'));
  assert.equal(state.earned, 5);
  assert.deepEqual(state.wrong, []);
});

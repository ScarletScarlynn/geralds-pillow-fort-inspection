import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, processCheckpoints, getRemainingCount } from '../src/rules.js';

test('initial state has all checkpoints undone', () => {
  const state = createInitialState();
  assert.equal(state.checkpoints.length, 4);
  assert.equal(getRemainingCount(state), 4);
});

test('stamp fires once when Gerald reaches the left post', () => {
  const state = createInitialState();
  const events = processCheckpoints(state, 147, 140, 860);
  assert.deepEqual(events, ['stamp']);
  assert.equal(state.checkpoints[0].done, true);
  assert.deepEqual(processCheckpoints(state, 147, 140, 860), []);
});

test('catch fires at the mug guard checkpoint', () => {
  const state = createInitialState();
  const events = processCheckpoints(state, 812, 140, 860);
  assert.deepEqual(events, ['catch']);
  assert.equal(state.checkpoints[3].done, true);
});

test('honk fires at boundary and resets when back inside', () => {
  const state = createInitialState();
  assert.deepEqual(processCheckpoints(state, 130, 140, 860), ['honk']);
  assert.deepEqual(processCheckpoints(state, 200, 140, 860), []);
  assert.equal(state.lastHonkSide, 0);
  assert.deepEqual(processCheckpoints(state, 870, 140, 860), ['honk']);
  assert.deepEqual(processCheckpoints(state, 870, 140, 860), []);
});

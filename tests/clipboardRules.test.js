import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  CHECKPOINTS,
  createInitialState,
  getCurrentCheckpoint,
  isNearCheckpoint,
  updateWobble,
  updateCatchWindow,
  catchClipboard,
  stampCurrentCheckpoint,
  resetGame,
  WOBBLE_RATE,
  TIP_THRESHOLD,
  CATCH_WINDOW,
  MAX_INCIDENTS,
} from '../src/clipboardRules.js';

test('initial state has first checkpoint pending and zero wobble', () => {
  const state = createInitialState();
  assert.equal(state.currentIndex, 0);
  assert.equal(state.wobble, 0);
  assert.equal(state.tipped, false);
  assert.equal(state.catchWindow, 0);
  assert.deepEqual(state.incidents, []);
  assert.equal(state.jar, 0);
  assert.equal(state.unnecessarySorries, 0);
  assert.equal(state.won, false);
  assert.equal(state.lost, false);
  assert.equal(state.spillStates.length, CHECKPOINTS.length);
  assert.equal(state.spillStates[0], 'pending');
});

test('checkpoints are ordered by x', () => {
  for (let i = 1; i < CHECKPOINTS.length; i++) {
    assert.ok(CHECKPOINTS[i].x > CHECKPOINTS[i - 1].x, `checkpoint ${i} x not increasing`);
  }
});

test('wobble increases with nudge and decreases when idle', () => {
  const state = createInitialState();
  updateWobble(state, 1, 0.5);
  assert.ok(state.wobble > 0);
  const before = state.wobble;
  updateWobble(state, 0, 0.5);
  assert.ok(state.wobble < before);
});

test('wobble clamps at 0', () => {
  const state = createInitialState();
  updateWobble(state, 0, 10);
  assert.equal(state.wobble, 0);
});

test('tip triggers at threshold and opens catch window', () => {
  const state = createInitialState();
  updateWobble(state, 1, TIP_THRESHOLD / WOBBLE_RATE + 0.01);
  assert.equal(state.tipped, true);
  assert.equal(state.catchWindow, CATCH_WINDOW);
  assert.equal(state.wobble, 1);
});

test('catch during window avoids incident and lowers wobble', () => {
  const state = createInitialState();
  updateWobble(state, 1, TIP_THRESHOLD / WOBBLE_RATE + 0.01);
  catchClipboard(state);
  assert.equal(state.tipped, false);
  assert.equal(state.catchWindow, 0);
  assert.equal(state.wobble, 0.4);
  assert.equal(state.incidents.length, 0);
  assert.equal(state.jar, 0);
  assert.equal(state.unnecessarySorries, 0);
});

test('expired catch window records incident and spill state', () => {
  const state = createInitialState();
  updateWobble(state, 1, TIP_THRESHOLD / WOBBLE_RATE + 0.01);
  updateCatchWindow(state, CATCH_WINDOW + 0.1);
  assert.equal(state.tipped, false);
  assert.equal(state.catchWindow, 0);
  assert.equal(state.wobble, 0);
  assert.equal(state.incidents.length, 1);
  assert.equal(state.jar, 1);
  assert.equal(state.unnecessarySorries, 1);
  assert.equal(state.spillStates[0], 'spilled');
  assert.equal(state.lastSpill.checkpointId, CHECKPOINTS[0].id);
});

test('stamp advances checkpoint when close and wobbly enough', () => {
  const state = createInitialState();
  const cp = getCurrentCheckpoint(state);
  assert.equal(isNearCheckpoint(state, cp.x), true);
  stampCurrentCheckpoint(state, cp.x);
  assert.equal(state.currentIndex, 1);
  assert.equal(state.spillStates[0], 'stamped');
});

test('stamp does nothing when far away', () => {
  const state = createInitialState();
  const cp = getCurrentCheckpoint(state);
  stampCurrentCheckpoint(state, cp.x - 1000);
  assert.equal(state.currentIndex, 0);
  assert.equal(state.spillStates[0], 'pending');
});

test('cannot stamp while tipped', () => {
  const state = createInitialState();
  updateWobble(state, 1, TIP_THRESHOLD / WOBBLE_RATE + 0.01);
  const cp = getCurrentCheckpoint(state);
  stampCurrentCheckpoint(state, cp.x);
  assert.equal(state.currentIndex, 0);
});

test('win after stamping all checkpoints in order', () => {
  const state = createInitialState();
  for (const cp of state.checkpoints) {
    stampCurrentCheckpoint(state, cp.x);
  }
  assert.equal(state.won, true);
  assert.equal(state.currentIndex, CHECKPOINTS.length);
});

test('lose after max incidents', () => {
  const state = createInitialState();
  for (let i = 0; i < MAX_INCIDENTS; i++) {
    updateWobble(state, 1, TIP_THRESHOLD / WOBBLE_RATE + 0.01);
    updateCatchWindow(state, CATCH_WINDOW + 0.01);
  }
  assert.equal(state.lost, true);
  assert.equal(state.incidents.length, MAX_INCIDENTS);
  assert.equal(state.jar, MAX_INCIDENTS);
  assert.equal(state.unnecessarySorries, MAX_INCIDENTS);
});

test('spill then stamp keeps spill history as spilled-stamped', () => {
  const state = createInitialState();
  updateWobble(state, 1, TIP_THRESHOLD / WOBBLE_RATE + 0.01);
  updateCatchWindow(state, CATCH_WINDOW + 0.01);
  assert.equal(state.spillStates[0], 'spilled');
  const cp = getCurrentCheckpoint(state);
  stampCurrentCheckpoint(state, cp.x);
  assert.equal(state.spillStates[0], 'spilled-stamped');
  assert.equal(state.currentIndex, 1);
});

test('updateWobble does nothing while tipped', () => {
  const state = createInitialState();
  state.tipped = true;
  state.wobble = 1;
  updateWobble(state, 1, 0.5);
  assert.equal(state.tipped, true);
  assert.equal(state.wobble, 1);
});

test('updateCatchWindow does nothing when not tipped', () => {
  const state = createInitialState();
  state.catchWindow = 0.5;
  updateCatchWindow(state, 0.1);
  assert.equal(state.catchWindow, 0.5);
});

test('catchClipboard does nothing when catch window expired', () => {
  const state = createInitialState();
  state.tipped = true;
  state.catchWindow = 0;
  state.wobble = 1;
  catchClipboard(state);
  assert.equal(state.tipped, true);
  assert.equal(state.wobble, 1);
});

test('getCurrentCheckpoint returns null after win', () => {
  const state = createInitialState();
  for (const cp of state.checkpoints) {
    stampCurrentCheckpoint(state, cp.x);
  }
  assert.equal(state.won, true);
  assert.equal(getCurrentCheckpoint(state), null);
});

test('stamp reduces wobble by 0.15 but not below zero', () => {
  const state = createInitialState();
  state.wobble = 0.2;
  const cp = getCurrentCheckpoint(state);
  stampCurrentCheckpoint(state, cp.x);
  assert.ok(Math.abs(state.wobble - 0.05) < 1e-9);
});

test('stamp does nothing when wobble is at threshold but not tipped', () => {
  const state = createInitialState();
  state.wobble = 1.0;
  state.tipped = false;
  const cp = getCurrentCheckpoint(state);
  stampCurrentCheckpoint(state, cp.x);
  assert.equal(state.currentIndex, 0);
  assert.equal(state.spillStates[0], 'pending');
});

test('isNearCheckpoint returns false after win', () => {
  const state = createInitialState();
  for (const cp of state.checkpoints) {
    stampCurrentCheckpoint(state, cp.x);
  }
  assert.equal(state.won, true);
  assert.equal(isNearCheckpoint(state, 500), false);
});

test('reset game restores initial state', () => {
  const state = createInitialState();
  updateWobble(state, 1, 1);
  stampCurrentCheckpoint(state, CHECKPOINTS[0].x);
  resetGame(state);
  assert.equal(state.currentIndex, 0);
  assert.equal(state.wobble, 0);
  assert.equal(state.tipped, false);
  assert.equal(state.incidents.length, 0);
  assert.equal(state.jar, 0);
  assert.equal(state.unnecessarySorries, 0);
  assert.equal(state.spillStates[0], 'pending');
});

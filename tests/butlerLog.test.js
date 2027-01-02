import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState, updateWobble, updateCatchWindow, CATCH_WINDOW, WOBBLE_RATE, TIP_THRESHOLD } from '../src/clipboardRules.js';
import { getButlerLog, getBadgeStatus, butlerIncidentLine } from '../src/butlerLog.js';

test('won state with no incidents gives full dignity badge', () => {
  const state = createInitialState();
  state.won = true;
  const log = getButlerLog(state);
  assert.equal(log.entries.length, 0);
  assert.equal(log.sorries, 'Unnecessary sorries recorded: 0');
  assert.equal(log.jar, 'Joint jar inspection fund: 0 credits');
  assert.equal(log.badge, 'The laminated badge survives with full dignity.');
  assert.match(log.stormQuiet, /the fort held/);
});

test('won state with incidents gives stained badge and adds entries', () => {
  const state = createInitialState();
  updateWobble(state, 1, TIP_THRESHOLD / WOBBLE_RATE + 0.01);
  updateCatchWindow(state, CATCH_WINDOW + 0.01);
  state.won = true;
  const log = getButlerLog(state);
  assert.equal(log.entries.length, 1);
  assert.match(log.entries[0], /Entry 1/);
  assert.match(log.entries[0], /Left Velvet Post/);
  assert.equal(log.sorries, 'Unnecessary sorries recorded: 1');
  assert.equal(log.jar, 'Joint jar inspection fund: 1 credits');
  assert.equal(log.badge, 'The laminated badge survives, though it now carries the faint scent of marshmallow and regret.');
});

test('lost state retires badge and reports storm-quiet escort', () => {
  const state = createInitialState();
  state.lost = true;
  const log = getButlerLog(state);
  assert.equal(log.badge, 'The laminated badge has been retired to the joint jar for safekeeping.');
  assert.match(log.stormQuiet, /Gerald has been escorted/);
});

test('butlerIncidentLine uses incident id and checkpoint name', () => {
  const line = butlerIncidentLine({ id: 3, checkpointName: 'Pillow Two' });
  assert.match(line, /Entry 3/);
  assert.match(line, /Pillow Two/);
  assert.match(line, /clipboard tipped/);
});

test('badge status prefers lost over won', () => {
  const state = createInitialState();
  state.lost = true;
  state.won = true;
  assert.equal(getBadgeStatus(state), 'The laminated badge has been retired to the joint jar for safekeeping.');
});

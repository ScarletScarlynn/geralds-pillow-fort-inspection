import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeLayout } from '../src/scaling.js';

test('computeLayout returns scale 1 and zero offsets for matching aspect', () => {
  const layout = computeLayout(1000, 600, 1000, 600);
  assert.equal(layout.scale, 1);
  assert.equal(layout.offsetX, 0);
  assert.equal(layout.offsetY, 0);
});

test('computeLayout letterboxes when aspect differs', () => {
  const layout = computeLayout(800, 600, 1000, 600);
  assert.equal(layout.scale, 0.8);
  assert.equal(layout.offsetX, 0);
  assert.equal(layout.offsetY, 60);
});

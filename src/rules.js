export const CHECKPOINTS = [
  { id: 'left-post', x: 147, type: 'stamp' },
  { id: 'center-post', x: 500, type: 'stamp' },
  { id: 'right-post', x: 852, type: 'stamp' },
  { id: 'mug-guard', x: 812, type: 'catch' },
];

export function createInitialState() {
  return {
    checkpoints: CHECKPOINTS.map((cp) => ({ ...cp, done: false })),
    lastHonkSide: 0,
  };
}

export function processCheckpoints(state, x, xMin, xMax) {
  const events = [];

  for (const cp of state.checkpoints) {
    if (!cp.done && Math.abs(x - cp.x) < 12) {
      cp.done = true;
      events.push(cp.type === 'stamp' ? 'stamp' : 'catch');
    }
  }

  const boundary = x <= xMin ? -1 : x >= xMax ? 1 : 0;
  if (boundary !== 0 && state.lastHonkSide !== boundary) {
    events.push('honk');
    state.lastHonkSide = boundary;
  } else if (boundary === 0) {
    state.lastHonkSide = 0;
  }

  return events;
}

export function getRemainingCount(state) {
  return state.checkpoints.filter((cp) => !cp.done).length;
}

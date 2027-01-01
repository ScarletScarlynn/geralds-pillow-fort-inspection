export const CHECKPOINTS = [
  { id: 'left-post', name: 'Left Velvet Post', x: 150 },
  { id: 'pillow-1', name: 'Pillow One', x: 215 },
  { id: 'pillow-2', name: 'Pillow Two', x: 285 },
  { id: 'pillow-3', name: 'Pillow Three', x: 355 },
  { id: 'pillow-4', name: 'Pillow Four', x: 425 },
  { id: 'pillow-5', name: 'Pillow Five', x: 495 },
  { id: 'pillow-6', name: 'Pillow Six', x: 565 },
  { id: 'pillow-7', name: 'Pillow Seven', x: 635 },
  { id: 'pillow-8', name: 'Pillow Eight', x: 705 },
  { id: 'blue-mug', name: 'Blue Mug on Guard Duty', x: 812 },
  { id: 'right-post', name: 'Right Velvet Post', x: 850 },
];

export const WOBBLE_RATE = 0.5;
export const RECOVER_RATE = 0.8;
export const TIP_THRESHOLD = 1.0;
export const CATCH_WINDOW = 0.75;
export const STAMP_RADIUS = 35;
export const MAX_INCIDENTS = 5;

export function createInitialState(checkpoints = CHECKPOINTS) {
  return {
    checkpoints: checkpoints.slice(),
    currentIndex: 0,
    wobble: 0,
    tipped: false,
    catchWindow: 0,
    incidents: [],
    jar: 0,
    unnecessarySorries: 0,
    won: false,
    lost: false,
    lastSpill: null,
    spillStates: checkpoints.map(() => 'pending'),
  };
}

export function getCurrentCheckpoint(state) {
  return state.checkpoints[state.currentIndex] || null;
}

export function isNearCheckpoint(state, x) {
  const cp = getCurrentCheckpoint(state);
  return cp ? Math.abs(x - cp.x) <= STAMP_RADIUS : false;
}

export function updateWobble(state, direction, dt) {
  if (state.won || state.lost) return state;
  if (state.tipped) return state;

  const normalized = Math.sign(direction);
  if (normalized !== 0) {
    state.wobble = Math.min(1, state.wobble + WOBBLE_RATE * dt);
  } else {
    state.wobble = Math.max(0, state.wobble - RECOVER_RATE * dt);
  }

  if (state.wobble >= TIP_THRESHOLD) {
    state.tipped = true;
    state.catchWindow = CATCH_WINDOW;
    state.wobble = 1;
  }
  return state;
}

export function updateCatchWindow(state, dt) {
  if (state.won || state.lost) return state;
  if (!state.tipped) return state;

  state.catchWindow = Math.max(0, state.catchWindow - dt);
  if (state.catchWindow === 0) {
    const current = getCurrentCheckpoint(state);
    const incident = {
      id: state.incidents.length + 1,
      checkpointId: current ? current.id : 'none',
      checkpointName: current ? current.name : 'Unknown',
      recovered: false,
    };
    state.incidents.push(incident);
    state.jar += 1;
    state.unnecessarySorries += 1;
    if (current) {
      const prev = state.spillStates[state.currentIndex];
      if (prev === 'pending') {
        state.spillStates[state.currentIndex] = 'spilled';
      } else if (prev === 'stamped') {
        state.spillStates[state.currentIndex] = 'spilled-stamped';
      }
    }
    state.lastSpill = incident;
    state.tipped = false;
    state.wobble = 0;
    state.catchWindow = 0;

    if (state.incidents.length >= MAX_INCIDENTS) {
      state.lost = true;
    }
  }
  return state;
}

export function catchClipboard(state) {
  if (state.won || state.lost) return state;
  if (!state.tipped || state.catchWindow <= 0) return state;

  state.tipped = false;
  state.catchWindow = 0;
  state.wobble = 0.4;
  return state;
}

export function stampCurrentCheckpoint(state, x) {
  if (state.won || state.lost) return state;
  if (state.tipped) return state;

  const cp = getCurrentCheckpoint(state);
  if (!cp) return state;
  if (Math.abs(x - cp.x) > STAMP_RADIUS) return state;
  if (state.wobble >= TIP_THRESHOLD) return state;

  const prevSpill = state.spillStates[state.currentIndex];
  if (prevSpill === 'pending') {
    state.spillStates[state.currentIndex] = 'stamped';
  } else if (prevSpill === 'spilled') {
    state.spillStates[state.currentIndex] = 'spilled-stamped';
  }
  state.currentIndex += 1;
  state.wobble = Math.max(0, state.wobble - 0.15);

  if (state.currentIndex >= state.checkpoints.length) {
    state.won = true;
  }
  return state;
}

export function resetGame(state) {
  const fresh = createInitialState(state.checkpoints);
  Object.assign(state, fresh);
  return state;
}

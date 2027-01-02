import { computeLayout } from './scaling.js';
import {
  createInitialState,
  updateWobble,
  updateCatchWindow,
  catchClipboard,
  stampCurrentCheckpoint,
  isNearCheckpoint,
  getCurrentCheckpoint,
  resetGame,
} from './clipboardRules.js';
import { getButlerLog, START_OVER_LABEL } from './butlerLog.js';
import { playStamp, playCatch, playHonk } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const LOGICAL_WIDTH = 1000;
const LOGICAL_HEIGHT = 600;

let canvasWidth = 0;
let canvasHeight = 0;
let scale = 1;
let offsetX = 0;
let offsetY = 0;
let dpr = 1;

function resize() {
  canvasWidth = window.innerWidth;
  canvasHeight = window.innerHeight;
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = canvasWidth * dpr;
  canvas.height = canvasHeight * dpr;
  const layout = computeLayout(canvasWidth, canvasHeight, LOGICAL_WIDTH, LOGICAL_HEIGHT);
  scale = layout.scale;
  offsetX = layout.offsetX;
  offsetY = layout.offsetY;
}

window.addEventListener('resize', resize);
resize();

function toLogical(clientX, clientY) {
  return {
    x: (clientX - offsetX) / scale,
    y: (clientY - offsetY) / scale,
  };
}

function pointInRect(x, y, rect) {
  return x >= rect.x && x <= rect.x + rect.w && y >= rect.y && y <= rect.y + rect.h;
}

let state = createInitialState();

const gerald = {
  x: 480,
  y: 500,
  baseY: 500,
  wobblePhase: 0,
  moving: false,
  targetX: null,
  speed: 4,
};

const startOverRect = { x: 350, y: 495, w: 300, h: 60 };
const readLogAloudRect = { x: 735, y: 160, w: 190, h: 50 };

const keys = new Set();
let lastHonkSide = 0;
window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D'].includes(e.key)) {
    e.preventDefault();
  }
  keys.add(e.key);
  if ((e.key === ' ' || e.key === 'Enter') && state.tipped && state.catchWindow > 0 && !state.won && !state.lost) {
    e.preventDefault();
    catchClipboard(state);
    playCatch();
  }
});
window.addEventListener('keyup', (e) => {
  keys.delete(e.key);
});

window.addEventListener('blur', () => {
  keys.clear();
});

let dragging = false;
let lastPointerX = 0;
let pointerMoved = false;
let pointerMovedThisFrame = false;
let pointerDir = 0;

canvas.addEventListener('pointerdown', (e) => {
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch (_) {}
  e.preventDefault();

  const pos = toLogical(e.clientX, e.clientY);

  if (state.won || state.lost) {
    if (pointInRect(pos.x, pos.y, startOverRect)) {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      resetGame(state);
      gerald.x = 480;
      gerald.targetX = null;
      gerald.moving = false;
      gerald.wobblePhase = 0;
    }
    if (pointInRect(pos.x, pos.y, readLogAloudRect)) {
      readButlerLogAloud();
    }
    return;
  }

  if (state.tipped && state.catchWindow > 0) {
    catchClipboard(state);
    playCatch();
    dragging = false;
    pointerMoved = false;
    lastPointerX = pos.x;
    return;
  }

  dragging = true;
  pointerMoved = false;
  lastPointerX = pos.x;
  gerald.targetX = null;
});

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
});

canvas.addEventListener('pointermove', (e) => {
  if (!dragging || state.won || state.lost) return;
  const pos = toLogical(e.clientX, e.clientY);
  const dx = pos.x - lastPointerX;
  if (Math.abs(dx) > 0.5) {
    pointerMoved = true;
    pointerMovedThisFrame = true;
    pointerDir = Math.sign(dx);
  }
  gerald.x += dx;
  gerald.x = Math.min(Math.max(gerald.x, 140), 860);
  lastPointerX = pos.x;
});

canvas.addEventListener('pointerup', (e) => {
  if (state.won || state.lost) return;
  if (dragging && !pointerMoved) {
    const pos = toLogical(e.clientX, e.clientY);
    gerald.targetX = pos.x;
  }
  dragging = false;
});

canvas.addEventListener('pointercancel', () => {
  dragging = false;
});

function update(dt) {
  if (state.won || state.lost) return;

  let moving = false;
  let moveDirection = 0;

  if (keys.has('ArrowLeft') || keys.has('a') || keys.has('A')) {
    gerald.x -= gerald.speed * dt * 60;
    moving = true;
    moveDirection = -1;
    gerald.targetX = null;
  }
  if (keys.has('ArrowRight') || keys.has('d') || keys.has('D')) {
    gerald.x += gerald.speed * dt * 60;
    moving = true;
    moveDirection = 1;
    gerald.targetX = null;
  }

  if (gerald.targetX !== null) {
    const diff = gerald.targetX - gerald.x;
    if (Math.abs(diff) < 4) {
      gerald.x = gerald.targetX;
      gerald.targetX = null;
    } else {
      gerald.x += Math.sign(diff) * gerald.speed * dt * 60;
      moving = true;
      moveDirection = Math.sign(diff);
    }
  }

  if (pointerMovedThisFrame) {
    moving = true;
    moveDirection = pointerDir;
  }

  gerald.x = Math.min(Math.max(gerald.x, 140), 860);

  const boundary = gerald.x <= 140 ? -1 : gerald.x >= 860 ? 1 : 0;
  if (boundary !== 0 && lastHonkSide !== boundary) {
    playHonk();
    lastHonkSide = boundary;
  } else if (boundary === 0) {
    lastHonkSide = 0;
  }

  gerald.moving = moving;
  gerald.wobblePhase += dt * (moving ? 10 : 4);
  gerald.y = gerald.baseY + Math.abs(Math.sin(gerald.wobblePhase)) * (moving ? 6 : 2);
  pointerMovedThisFrame = false;

  updateWobble(state, moveDirection, dt);
  updateCatchWindow(state, dt);

  if (!state.tipped && !state.won && !state.lost && isNearCheckpoint(state, gerald.x)) {
    stampCurrentCheckpoint(state, gerald.x);
    playStamp();
  }
}

function drawFort() {
  ctx.fillStyle = '#2a2a40';
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  ctx.fillStyle = '#6b5b95';
  ctx.fillRect(120, 260, 760, 220);

  ctx.fillStyle = '#53436b';
  ctx.fillRect(120, 260, 760, 20);

  const floorY = 520;
  ctx.fillStyle = '#b98a5e';
  ctx.fillRect(0, floorY, LOGICAL_WIDTH, LOGICAL_HEIGHT - floorY);

  ctx.fillStyle = '#8e3b3b';
  ctx.beginPath();
  ctx.ellipse(500, 560, 340, 35, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d9a066';
  ctx.lineWidth = 4;
  ctx.stroke();

  const pillowColors = ['#ff6f61', '#ffcc5c', '#88d8b0', '#6a4c93', '#f7cac9', '#ffb347', '#8fd3f4'];
  for (let i = 0; i < 12; i++) {
    const x = 160 + (i % 6) * 90 + (i % 2) * 15;
    const y = 290 + Math.floor(i / 6) * 65 + (i % 3) * 12;
    ctx.fillStyle = pillowColors[i % pillowColors.length];
    ctx.fillRect(x, y, 70, 45);
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.fillRect(x + 6, y + 6, 70, 45);
  }

  const ropeY = 440;
  ctx.strokeStyle = '#b22222';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(150, ropeY);
  ctx.quadraticCurveTo(300, 380, 500, ropeY);
  ctx.quadraticCurveTo(700, 380, 850, ropeY);
  ctx.stroke();

  ctx.fillStyle = '#8b4513';
  ctx.fillRect(140, ropeY - 10, 14, 70);
  ctx.fillRect(845, ropeY - 10, 14, 70);
  ctx.fillStyle = '#d4af37';
  ctx.beginPath();
  ctx.arc(147, ropeY - 12, 8, 0, Math.PI * 2);
  ctx.arc(852, ropeY - 12, 8, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#6b4f32';
  ctx.fillRect(780, 490, 60, 30);
  ctx.fillStyle = '#4a3a2e';
  ctx.fillRect(775, 485, 70, 8);

  ctx.save();
  ctx.shadowColor = 'rgba(120,160,255,0.7)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = '#3b67a5';
  ctx.beginPath();
  ctx.arc(812, 480, 14, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = '#2a4f7a';
  ctx.fillRect(806, 478, 14, 6);
  ctx.fillStyle = '#f5f0e6';
  ctx.fillRect(808, 466, 10, 4);
}

function drawCheckpoints() {
  const current = getCurrentCheckpoint(state);
  const currentIndex = state.currentIndex;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  for (let i = 0; i < state.checkpoints.length; i++) {
    const cp = state.checkpoints[i];
    const spill = state.spillStates[i];
    const x = cp.x;
    const y = 448;

    if (i === currentIndex && !state.won && !state.lost) {
      ctx.save();
      ctx.strokeStyle = '#f2e7c3';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    if (spill === 'stamped' || spill === 'spilled-stamped') {
      ctx.fillStyle = spill === 'stamped' ? '#4caf50' : '#e68a2e';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('✓', x, y);
    } else if (spill === 'spilled') {
      ctx.fillStyle = '#c62828';
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px sans-serif';
      ctx.fillText('✗', x, y);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fill();
      ctx.fillStyle = '#1a1a2e';
      ctx.font = 'bold 12px sans-serif';
      ctx.fillText(i + 1, x, y);
    }
  }
}

function drawGerald() {
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.beginPath();
  ctx.ellipse(gerald.x, gerald.y + 12, 30, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  const sway = Math.sin(gerald.wobblePhase) * (gerald.moving ? 0.12 : 0.04);
  ctx.translate(gerald.x, gerald.y);
  ctx.rotate(sway);

  ctx.fillStyle = '#1f1f2e';
  ctx.beginPath();
  ctx.ellipse(0, -40, 22, 38, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f2f2f2';
  ctx.beginPath();
  ctx.ellipse(0, -30, 12, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#b22222';
  ctx.fillRect(-12, -52, 8, 8);
  ctx.fillRect(4, -52, 8, 8);
  ctx.beginPath();
  ctx.arc(0, -48, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffcc99';
  ctx.beginPath();
  ctx.arc(0, -76, 18, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#111';
  ctx.fillRect(-16, -100, 32, 18);
  ctx.fillRect(-10, -112, 20, 12);

  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(-6, -78, 2, 0, Math.PI * 2);
  ctx.arc(6, -78, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(18, -50);
  ctx.rotate(-0.15);
  ctx.fillStyle = '#8b5a2b';
  ctx.fillRect(0, 0, 16, 22);
  ctx.fillStyle = '#f9f4e8';
  ctx.fillRect(2, 3, 12, 14);
  ctx.fillStyle = '#c0c0c0';
  ctx.fillRect(4, -3, 8, 4);
  ctx.restore();

  ctx.restore();
}

function drawGeraldBowing() {
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.beginPath();
  ctx.ellipse(gerald.x, gerald.y + 12, 30, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(gerald.x, gerald.y);
  ctx.rotate(0.18);

  ctx.fillStyle = '#1f1f2e';
  ctx.beginPath();
  ctx.ellipse(0, -40, 22, 38, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#f2f2f2';
  ctx.beginPath();
  ctx.ellipse(0, -30, 12, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#b22222';
  ctx.fillRect(-12, -52, 8, 8);
  ctx.fillRect(4, -52, 8, 8);
  ctx.beginPath();
  ctx.arc(0, -48, 4, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffcc99';
  ctx.beginPath();
  ctx.arc(4, -64, 18, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#111';
  ctx.fillRect(-12, -88, 32, 18);
  ctx.fillRect(-6, -100, 20, 12);

  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(-2, -66, 2, 0, Math.PI * 2);
  ctx.arc(10, -66, 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  ctx.fillStyle = '#f2e7c3';
  ctx.font = 'bold 18px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.fillText('Gerald bows with full butler dignity.', gerald.x, gerald.y - 120);
}

function drawText(text, x, y, maxWidth) {
  const words = text.split(' ');
  let line = '';
  let lineY = y;
  for (const word of words) {
    const testLine = line ? `${line} ${word}` : word;
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, lineY);
      line = word;
      lineY += 28;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, lineY);
  }
}

function readButlerLogAloud() {
  if (!('speechSynthesis' in window)) return;
  const log = getButlerLog(state);
  const lines = [...log.entries, log.sorries, log.jar, log.badge, log.stormQuiet];
  const utterance = new SpeechSynthesisUtterance(lines.join('. '));
  utterance.rate = 0.9;
  utterance.pitch = 0.7;
  utterance.lang = 'en-GB';
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

function drawEndScreen() {
  const log = getButlerLog(state);

  ctx.fillStyle = 'rgba(10,10,20,0.88)';
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#d4af37';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(state.won ? 'Pillow-Fort Inspection Blessed' : 'Soggy Disgrace at the Fort', 500, 55);

  ctx.fillStyle = '#f2e7c3';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('Butler-Voice Incident Log', 500, 110);

  ctx.textAlign = 'left';
  ctx.font = '16px sans-serif';
  ctx.fillStyle = '#f2e7c3';
  let y = 150;
  if (log.entries.length === 0) {
    drawText('No incidents. Gerald was the very soul of dignity.', 70, y, 860);
    y += 40;
  } else {
    for (const entry of log.entries) {
      drawText(entry, 70, y, 860);
      y += 28 * (Math.ceil(ctx.measureText(entry).width / 860) || 1);
    }
    y += 16;
  }

  drawText(log.sorries, 70, y, 860);
  y += 32;
  drawText(log.jar, 70, y, 860);
  y += 32;
  drawText(log.badge, 70, y, 860);
  y += 32;
  drawText(log.stormQuiet, 70, y, 860);

  ctx.fillStyle = '#d4af37';
  ctx.fillRect(startOverRect.x, startOverRect.y, startOverRect.w, startOverRect.h);
  ctx.strokeStyle = '#f2e7c3';
  ctx.lineWidth = 2;
  ctx.strokeRect(startOverRect.x, startOverRect.y, startOverRect.w, startOverRect.h);
  ctx.fillStyle = '#1a1a2e';
  ctx.font = 'bold 20px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(START_OVER_LABEL, startOverRect.x + startOverRect.w / 2, startOverRect.y + startOverRect.h / 2);

  ctx.fillStyle = '#d4af37';
  ctx.fillRect(735, 60, 190, 80);
  ctx.strokeStyle = '#f2e7c3';
  ctx.lineWidth = 2;
  ctx.strokeRect(735, 60, 190, 80);
  ctx.fillStyle = '#1a1a2e';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('LAMINATED', 830, 80);
  ctx.fillText('BADGE', 830, 100);

  ctx.fillStyle = '#c9a227';
  ctx.fillRect(readLogAloudRect.x, readLogAloudRect.y, readLogAloudRect.w, readLogAloudRect.h);
  ctx.strokeStyle = '#f2e7c3';
  ctx.lineWidth = 2;
  ctx.strokeRect(readLogAloudRect.x, readLogAloudRect.y, readLogAloudRect.w, readLogAloudRect.h);
  ctx.fillStyle = '#1a1a2e';
  ctx.font = 'bold 15px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Read Log Aloud', readLogAloudRect.x + readLogAloudRect.w / 2, readLogAloudRect.y + readLogAloudRect.h / 2);
}

function drawUI() {
  ctx.save();
  const titleSize = Math.min(48, Math.max(24, 24 / scale));
  const subSize = Math.min(30, Math.max(16, 16 / scale));
  const jarSize = Math.min(28, Math.max(14, 14 / scale));

  ctx.fillStyle = 'rgba(20,20,30,0.6)';
  const boxX = 20;
  const boxY = 20;
  ctx.font = `bold ${titleSize}px sans-serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  const title = "Gerald's Pillow-Fort Inspection";
  const titleWidth = ctx.measureText(title).width;
  ctx.font = `${subSize}px sans-serif`;
  const sub = '← → / drag / tap to nudge Gerald';
  const subWidth = ctx.measureText(sub).width;
  const boxW = Math.max(titleWidth, subWidth) + 30;
  const boxH = titleSize + subSize + 20;
  ctx.fillRect(boxX, boxY, boxW, boxH);
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 2;
  ctx.strokeRect(boxX, boxY, boxW, boxH);

  ctx.fillStyle = '#f2f2f2';
  ctx.font = `bold ${titleSize}px sans-serif`;
  ctx.fillText(title, boxX + 15, boxY + 5);
  ctx.font = `${subSize}px sans-serif`;
  ctx.fillStyle = '#ddd';
  ctx.fillText(sub, boxX + 15, boxY + 5 + titleSize + 5);

  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#f2e7c3';
  ctx.font = `${jarSize}px sans-serif`;
  ctx.fillText(`Jar: ${state.jar} | Sorries: ${state.unnecessarySorries}`, 970, 30);
  ctx.restore();
}

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  ctx.fillStyle = '#2a2a40';
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offsetX, dpr * offsetY);

  drawFort();
  drawCheckpoints();
  if (state.won) {
    drawGeraldBowing();
  } else {
    drawGerald();
  }

  if (state.won || state.lost) {
    drawEndScreen();
  } else {
    drawUI();
  }
}

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min((now - lastTime) / 1000, 0.05);
  lastTime = now;
  update(dt);
  draw();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
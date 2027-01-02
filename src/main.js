import { computeLayout } from './scaling.js';
import { playStamp, playCatch, playHonk } from './audio.js';
import { createInitialState, processCheckpoints } from './rules.js';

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

const gerald = {
  x: 480,
  y: 500,
  baseY: 500,
  wobblePhase: 0,
  moving: false,
  targetX: null,
  pointerTargetX: null,
  speed: 14,
};

const geraldState = createInitialState();

const keys = new Set();
let interactionStarted = false;
window.addEventListener('keydown', (e) => {
  if (['ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D'].includes(e.key)) {
    e.preventDefault();
  }
  keys.add(e.key);
  interactionStarted = true;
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

canvas.addEventListener('pointerdown', (e) => {
  try {
    canvas.setPointerCapture(e.pointerId);
  } catch (_) {}
  e.preventDefault();
  dragging = true;
  interactionStarted = true;
  pointerMoved = false;
  const pos = toLogical(e.clientX, e.clientY);
  lastPointerX = pos.x;
  gerald.targetX = null;
  gerald.pointerTargetX = pos.x;
});

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
});

canvas.addEventListener('pointermove', (e) => {
  if (!dragging) return;
  const pos = toLogical(e.clientX, e.clientY);
  const dx = pos.x - lastPointerX;
  if (Math.abs(dx) > 0.5) {
      pointerMoved = true;
      pointerMovedThisFrame = true;
    }
  gerald.pointerTargetX = pos.x;
  lastPointerX = pos.x;
});

canvas.addEventListener('pointerup', (e) => {
  if (dragging) {
    const pos = toLogical(e.clientX, e.clientY);
    if (!pointerMoved) {
      gerald.targetX = pos.x;
    } else {
      gerald.targetX = null;
    }
  }
  gerald.pointerTargetX = null;
  dragging = false;
});

canvas.addEventListener('pointercancel', () => {
  dragging = false;
  gerald.pointerTargetX = null;
});

function update(dt) {
  let moving = false;

  const left = keys.has('ArrowLeft') || keys.has('a') || keys.has('A');
  const right = keys.has('ArrowRight') || keys.has('d') || keys.has('D');

  if (left || right) {
    if (left) gerald.x -= gerald.speed * dt * 60;
    if (right) gerald.x += gerald.speed * dt * 60;
    moving = true;
    gerald.targetX = null;
    gerald.pointerTargetX = null;
  }

  if (gerald.pointerTargetX !== null) {
    gerald.x = gerald.pointerTargetX;
    gerald.pointerTargetX = null;
    moving = true;
  }

  if (gerald.targetX !== null) {
    const diff = gerald.targetX - gerald.x;
    if (Math.abs(diff) < 2) {
      gerald.x = gerald.targetX;
      gerald.targetX = null;
    } else {
      gerald.x += Math.sign(diff) * gerald.speed * dt * 60;
      moving = true;
    }
  }

  if (pointerMovedThisFrame) moving = true;

  gerald.x = Math.min(Math.max(gerald.x, 140), 860);
  gerald.moving = moving;
  gerald.wobblePhase += dt * (moving ? 10 : 4);
  gerald.y = gerald.baseY + Math.abs(Math.sin(gerald.wobblePhase)) * (moving ? 6 : 2);
  pointerMovedThisFrame = false;

  if (interactionStarted) {
    const events = processCheckpoints(geraldState, gerald.x, 140, 860);
    for (const event of events) {
      if (event === 'stamp') playStamp();
      else if (event === 'catch') playCatch();
      else if (event === 'honk') playHonk();
    }
  }
}

function drawFort() {
  // room background
  ctx.fillStyle = '#2a2a40';
  ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

  // back wall
  ctx.fillStyle = '#6b5b95';
  ctx.fillRect(120, 260, 760, 220);

  // wall trim / wainscot
  ctx.fillStyle = '#53436b';
  ctx.fillRect(120, 260, 760, 20);

  // floor
  const floorY = 520;
  ctx.fillStyle = '#b98a5e';
  ctx.fillRect(0, floorY, LOGICAL_WIDTH, LOGICAL_HEIGHT - floorY);

  // rug
  ctx.fillStyle = '#8e3b3b';
  ctx.beginPath();
  ctx.ellipse(500, 560, 340, 35, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#d9a066';
  ctx.lineWidth = 4;
  ctx.stroke();

  // pillow pile (more pillows)
  const pillowColors = ['#ff6f61', '#ffcc5c', '#88d8b0', '#6a4c93', '#f7cac9', '#ffb347', '#8fd3f4'];
  for (let i = 0; i < 12; i++) {
    const x = 160 + (i % 6) * 90 + (i % 2) * 15;
    const y = 290 + Math.floor(i / 6) * 65 + (i % 3) * 12;
    ctx.fillStyle = pillowColors[i % pillowColors.length];
    ctx.fillRect(x, y, 70, 45);
    ctx.fillStyle = 'rgba(0,0,0,0.1)';
    ctx.fillRect(x + 6, y + 6, 70, 45);
  }

  // velvet rope posts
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

  // side table with blue mug on guard duty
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

function drawGerald() {
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.beginPath();
  ctx.ellipse(gerald.x, gerald.y + 12, 30, 8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  const sway = Math.sin(gerald.wobblePhase) * (gerald.moving ? 0.12 : 0.04);
  ctx.translate(gerald.x, gerald.y);
  ctx.rotate(sway);

  // body
  ctx.fillStyle = '#1f1f2e';
  ctx.beginPath();
  ctx.ellipse(0, -40, 22, 38, 0, 0, Math.PI * 2);
  ctx.fill();

  // belly
  ctx.fillStyle = '#f2f2f2';
  ctx.beginPath();
  ctx.ellipse(0, -30, 12, 22, 0, 0, Math.PI * 2);
  ctx.fill();

  // bow tie
  ctx.fillStyle = '#b22222';
  ctx.fillRect(-12, -52, 8, 8);
  ctx.fillRect(4, -52, 8, 8);
  ctx.beginPath();
  ctx.arc(0, -48, 4, 0, Math.PI * 2);
  ctx.fill();

  // head
  ctx.fillStyle = '#ffcc99';
  ctx.beginPath();
  ctx.arc(0, -76, 18, 0, Math.PI * 2);
  ctx.fill();

  // top hat
  ctx.fillStyle = '#111';
  ctx.fillRect(-16, -100, 32, 18);
  ctx.fillRect(-10, -112, 20, 12);

  // eyes
  ctx.fillStyle = '#000';
  ctx.beginPath();
  ctx.arc(-6, -78, 2, 0, Math.PI * 2);
  ctx.arc(6, -78, 2, 0, Math.PI * 2);
  ctx.fill();

  // clipboard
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

function drawUI() {
  ctx.save();
  ctx.fillStyle = 'rgba(20,20,30,0.6)';
  const boxX = 20;
  const boxY = 20;
  const titleSize = Math.max(24, 18 / scale);
  const subSize = Math.max(16, 12 / scale);
  ctx.font = `bold ${titleSize}px sans-serif`;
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
  ctx.fillText(title, boxX + 15, boxY + titleSize + 5);
  ctx.font = `${subSize}px sans-serif`;
  ctx.fillStyle = '#ddd';
  ctx.fillText(sub, boxX + 15, boxY + titleSize + 5 + subSize + 3);
  ctx.restore();
}

function draw() {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, canvasWidth, canvasHeight);
  ctx.fillStyle = '#2a2a40';
  ctx.fillRect(0, 0, canvasWidth, canvasHeight);
  ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * offsetX, dpr * offsetY);

  drawFort();
  drawGerald();
  drawUI();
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

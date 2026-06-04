/// <reference lib="dom" />

/* ── Types ── */
type CellType = 'empty' | 'snake' | 'snake-head' | 'food' | 'special-food' | 'obstacle';

interface SnakeStateData {
  grid: CellType[][];
  snake: { row: number; col: number }[];
  food: { row: number; col: number };
  score: number;
  status: string;
  speed: string;
  gridSize: number;
  level: number;
  wrapMode: boolean;
  enableWalls: boolean;
  obstacles: { row: number; col: number }[];
  time: number;
}

/* ── VS Code bridge ── */
declare const acquireVsCodeApi: () => {
  postMessage: (msg: unknown) => void;
  getState: () => unknown;
  setState: (s: unknown) => void;
};
const vscode = acquireVsCodeApi();

/* ── State ── */
let game: SnakeStateData | null = null;
let lastRender: number = 0;
let iconUri: string = '';

/* ── Init ── */
function init() {
  buildUI();
  bindEvents();
  showMenu();
  vscode.postMessage({ type: 'ready' });
}

/* ── Build UI ── */
function buildUI() {
  const root = document.getElementById('root')!;
  root.innerHTML = '';

  const wrap = el('div', 'snake-wrap');

  // Header bar
  const bar = el('div', 'snake-bar hidden');
  bar.id = 'bar';
  bar.innerHTML = `
    <div class="snake-bar-left">
      <span class="snake-level" id="level">Lvl 1</span>
      <span class="snake-score" id="score">Score: 0</span>
    </div>
    <div class="snake-bar-right">
      <span class="snake-timer" id="timer">00:00</span>
    </div>
  `;
  wrap.appendChild(bar);

  // Board
  const board = el('div', 'snake-board hidden');
  board.id = 'board';
  wrap.appendChild(board);

  // Overlay
  const overlay = el('div', 'snake-overlay hidden');
  overlay.id = 'overlay';
  wrap.appendChild(overlay);

  // Toolbar
  const toolbar = el('div', 'snake-toolbar hidden');
  toolbar.id = 'toolbar';
  toolbar.innerHTML = `
    <button class="snake-tbtn" id="btn-menu" title="Menu (M)"><span class="tbtn-icon">☰</span></button>
    <button class="snake-tbtn" id="btn-pause" title="Pause (P/ESC)"><span class="tbtn-icon">⏸</span></button>
    <button class="snake-tbtn" id="btn-restart" title="Restart"><span class="tbtn-icon">↻</span></button>
  `;
  wrap.appendChild(toolbar);

  // Controls info
  const controls = el('div', 'snake-controls');
  controls.innerHTML = `
    <kbd>↑</kbd> <kbd>↓</kbd> <kbd>←</kbd> <kbd>→</kbd> or
    <kbd>W</kbd> <kbd>S</kbd> <kbd>A</kbd> <kbd>D</kbd> to move &nbsp;·&nbsp;
    <kbd>P</kbd> / <kbd>ESC</kbd> to pause &nbsp;·&nbsp;
    <kbd>M</kbd> for menu
  `;
  wrap.appendChild(controls);

  // Menu
  const menu = el('div', 'snake-menu');
  menu.id = 'menu';
  menu.innerHTML = `
    <div style="text-align:center;margin-bottom:8px;">
      <div id="menu-icon-wrap" style="font-size:24px;font-weight:700;letter-spacing:2px;display:flex;align-items:center;justify-content:center;gap:6px;">SNAKE</div>
    </div>
    <div class="snake-speed-row" id="speed-row">
      <button class="snake-speed-btn" data-speed="slow">Slow</button>
      <button class="snake-speed-btn active" data-speed="medium">Medium</button>
      <button class="snake-speed-btn" data-speed="fast">Fast</button>
      <button class="snake-speed-btn" data-speed="insane">Insane</button>
    </div>
    <button class="snake-mbtn" id="m-new">Start Game</button>
    <button class="snake-mbtn" id="m-highscores">High Scores</button>
    <button class="snake-mbtn" id="m-settings">Settings</button>
  `;
  wrap.appendChild(menu);

  root.appendChild(wrap);
}

/* ── Event bindings ── */
function bindEvents() {
  byId('btn-menu').addEventListener('click', () => post('menu'));
  byId('btn-pause').addEventListener('click', () => post('pause'));
  byId('btn-restart').addEventListener('click', () => post('restart'));

  byId('m-new').addEventListener('click', () => post('newGame'));
  byId('m-highscores').addEventListener('click', () => post('highScores'));
  byId('m-settings').addEventListener('click', () => post('settings'));

  // Speed buttons
  document.querySelectorAll('.snake-speed-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.snake-speed-btn').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      post('setSpeed', (btn as HTMLElement).dataset.speed);
    });
  });

  document.addEventListener('keydown', onKey);
  document.addEventListener('keyup', onKeyUp);

  window.addEventListener('message', (ev) => {
    const msg = ev.data;
    if (msg.type === 'gameState') {
      game = msg.payload as SnakeStateData;
      showGame();
      render();
    } else if (msg.type === 'welcome') {
      const p = msg.payload as { speed?: string; iconUri?: string };
      showMenu(p?.speed, p?.iconUri);
    } else if (msg.type === 'highScores') {
      showHighScores(msg.payload as { score: number; level: number; date: string }[]);
    }
  });

  byId('overlay').addEventListener('click', (e) => {
    const target = e.target as HTMLElement;
    const btn = target.closest('button');
    if (!btn) { return; }
    switch (btn.id) {
      case 'ov-new': post('newGame'); break;
      case 'ov-menu': post('menu'); break;
      case 'ov-resume': post('pause'); break;
      case 'hs-close': byId('overlay').classList.add('hidden'); break;
    }
  });
}

/* ── Keyboard ── */
const heldDirs = new Set<string>();

function dirFromKey(k: string): string | null {
  if (k === 'ArrowUp' || k === 'w' || k === 'W') { return 'up'; }
  if (k === 'ArrowDown' || k === 's' || k === 'S') { return 'down'; }
  if (k === 'ArrowLeft' || k === 'a' || k === 'A') { return 'left'; }
  if (k === 'ArrowRight' || k === 'd' || k === 'D') { return 'right'; }
  return null;
}

function resolveDirs() {
  if (heldDirs.size === 0) { return; }
  if (heldDirs.has('up')) { post('direction', 'up'); return; }
  if (heldDirs.has('down')) { post('direction', 'down'); return; }
  if (heldDirs.has('left')) { post('direction', 'left'); return; }
  if (heldDirs.has('right')) { post('direction', 'right'); }
}

function onKey(e: KeyboardEvent) {
  const k = e.key;
  const dir = dirFromKey(k);
  if (dir) {
    e.preventDefault();
    heldDirs.add(dir);
    resolveDirs();
    return;
  }
  if (k === 'p' || k === 'P' || k === 'Escape') { e.preventDefault(); post('pause'); return; }
  if (k === 'm' || k === 'M') { e.preventDefault(); post('menu'); return; }
  if (e.ctrlKey && k === 'z') { e.preventDefault(); post('undo'); }
}

function onKeyUp(e: KeyboardEvent) {
  const dir = dirFromKey(e.key);
  if (dir) {
    heldDirs.delete(dir);
    resolveDirs();
  }
}

/* ── Post to extension host ── */
function post(type: string, ...args: unknown[]) {
  vscode.postMessage({ type, payload: args });
}

/* ── View switching ── */
function showMenu(speed?: string, icon?: string) {
  byId('menu').classList.remove('hidden');
  byId('board').classList.add('hidden');
  byId('toolbar').classList.add('hidden');
  byId('bar').classList.add('hidden');
  byId('overlay').classList.add('hidden');
  document.querySelector('.snake-controls')?.classList.add('hidden');
  game = null;
  if (icon) { iconUri = icon; }
  if (iconUri) {
    byId('menu-icon-wrap').innerHTML = `<img src="${iconUri}" style="height:24px;width:24px;vertical-align:middle;"> SNAKE`;
  }
  if (speed) {
    document.querySelectorAll('.snake-speed-btn').forEach(b => {
      b.classList.toggle('active', (b as HTMLElement).dataset.speed === speed);
    });
  }
}

function showGame() {
  byId('menu').classList.add('hidden');
  byId('board').classList.remove('hidden');
  byId('toolbar').classList.remove('hidden');
  byId('bar').classList.remove('hidden');
  document.querySelector('.snake-controls')?.classList.remove('hidden');
}

/* ── Render ── */
function render() {
  if (!game) { return; }
  const now = Date.now();
  if (now - lastRender < 16) { return; }
  lastRender = now;
  renderBoard();
  renderBar();
  renderOverlay();
}

function renderBoard() {
  if (!game) { return; }
  const board = byId('board');
  const gs = game.gridSize;
  const cellSize = Math.min(
    Math.floor((board.parentElement!.clientWidth - 24) / gs),
    Math.floor((window.innerHeight - 160) / gs),
    28
  );

  board.style.gridTemplateColumns = `repeat(${gs}, ${cellSize}px)`;
  board.style.gridTemplateRows = `repeat(${gs}, ${cellSize}px)`;

  // Build cells
  let html = '';
  for (let r = 0; r < gs; r++) {
    for (let c = 0; c < gs; c++) {
      const type = game!.grid[r]?.[c] || 'empty';
      html += `<div class="snake-cell ${type}"></div>`;
    }
  }
  board.innerHTML = html;
}

function renderBar() {
  if (!game) { return; }
  byId('score').textContent = `Score: ${game.score}`;
  byId('level').textContent = `Lvl ${game.level}`;
  byId('timer').textContent = fmt(game.time);
}

function renderOverlay() {
  if (!game) { return; }
  const ov = byId('overlay');
  ov.className = 'snake-overlay';

  if (game.status === 'won') {
    ov.classList.add('won');
    ov.innerHTML = `<div class="overlay-box"><div class="overlay-title">You Won!</div><div class="overlay-sub">Score: ${game.score} &middot; Level: ${game.level}</div><div class="overlay-buttons"><button class="snake-mbtn" id="ov-new">Play Again</button><button class="snake-mbtn" id="ov-menu">Return to Menu</button></div></div>`;
    ov.classList.remove('hidden');
  } else if (game.status === 'lost') {
    ov.classList.add('lost');
    ov.innerHTML = `<div class="overlay-box"><div class="overlay-title">Game Over</div><div class="overlay-sub">Score: ${game.score} &middot; Level: ${game.level}</div><div class="overlay-buttons"><button class="snake-mbtn" id="ov-new">Try Again</button><button class="snake-mbtn" id="ov-menu">Return to Menu</button></div></div>`;
    ov.classList.remove('hidden');
  } else if (game.status === 'paused') {
    ov.innerHTML = `<div class="overlay-box"><div class="overlay-title">Paused</div><div class="overlay-buttons"><button class="snake-mbtn" id="ov-resume">Resume</button><button class="snake-mbtn" id="ov-menu">Return to Menu</button></div></div>`;
    ov.classList.remove('hidden');
  } else {
    ov.classList.add('hidden');
  }
}

/* ── High Scores ── */
function showHighScores(scores: { score: number; level: number; date: string }[]) {
  const ov = byId('overlay');
  let rows = '';
  if (scores.length === 0) {
    rows = '<div style="font-size:12px;color:var(--vscode-descriptionForeground);padding:8px;">No scores yet!</div>';
  } else {
    const sorted = [...scores].sort((a, b) => b.score - a.score).slice(0, 10);
    sorted.forEach((s, i) => {
      const medal = i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : '';
      rows += `<div class="highscore-row"><span class="highscore-rank">${medal || `#${i + 1}`}</span><span class="highscore-val">${s.score}</span><span class="highscore-lvl">Lvl ${s.level}</span></div>`;
    });
  }

  ov.innerHTML = `<div class="overlay-box highscore-overlay">
    <div class="overlay-title">High Scores</div>
    <div class="highscore-list">${rows}</div>
    <button class="snake-mbtn" id="hs-close">Close</button>
  </div>`;
  ov.classList.remove('hidden');
}

/* ── Helpers ── */
function el(tag: string, cls: string): HTMLElement {
  const e = document.createElement(tag);
  e.className = cls;
  return e;
}

function byId(id: string): HTMLElement {
  return document.getElementById(id)!;
}

function fmt(s: number): string {
  return `${Math.floor(s / 60).toString().padStart(2, '0')}:${(s % 60).toString().padStart(2, '0')}`;
}

/* ── Go ── */
init();

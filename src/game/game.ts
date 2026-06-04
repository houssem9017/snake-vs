import { SnakeGameState, Direction, Position, Speed, GridCell } from './types';

const SPEED_MS: Record<Speed, number> = {
  slow: 200,
  medium: 150,
  fast: 100,
  insane: 50,
};

export function getIntervalMs(speed: Speed): number {
  return SPEED_MS[speed];
}

export function getEffectiveIntervalMs(speed: Speed, level: number): number {
  return Math.round(SPEED_MS[speed] * Math.pow(0.96, level - 1));
}

export function createGameState(gridSize: number, speed: Speed, wrapMode: boolean, enableWalls: boolean): SnakeGameState {
  const startRow = Math.floor(gridSize / 2);
  const startCol = Math.floor(gridSize / 3);

  const snake: Position[] = [
    { row: startRow, col: startCol + 2 },
    { row: startRow, col: startCol + 1 },
    { row: startRow, col: startCol },
  ];

  const obstacles: Position[] = enableWalls ? generateObstacles(gridSize, snake) : [];

  const state: SnakeGameState = {
    grid: [],
    snake,
    food: { row: 0, col: 0 },
    direction: 'right',
    nextDirection: 'right',
    score: 0,
    status: 'idle',
    speed,
    gridSize,
    wrapMode,
    enableWalls,
    level: 1,
    foodEaten: 0,
    obstacles,
    time: 0,
  };

  state.grid = buildGrid(state);
  state.food = placeFood(state);
  state.grid = buildGrid(state);
  return state;
}

function generateObstacles(gridSize: number, snake: Position[]): Position[] {
  const obstacles: Position[] = [];
  const snakeSet = new Set(snake.map(p => `${p.row},${p.col}`));
  const wallCount = Math.floor(gridSize * 0.6);

  for (let i = 0; i < wallCount; i++) {
    const r = Math.floor(Math.random() * gridSize);
    const c = Math.floor(Math.random() * gridSize);
    const key = `${r},${c}`;
    if (!snakeSet.has(key) && !obstacles.some(o => o.row === r && o.col === c)) {
      // Avoid center area
      const center = Math.floor(gridSize / 2);
      if (Math.abs(r - center) + Math.abs(c - center) > 3) {
        obstacles.push({ row: r, col: c });
      }
    }
  }
  return obstacles;
}

export function buildGrid(state: SnakeGameState): GridCell[][] {
  const { gridSize, snake, food, obstacles } = state;
  const grid: GridCell[][] = [];

  for (let r = 0; r < gridSize; r++) {
    grid[r] = [];
    for (let c = 0; c < gridSize; c++) {
      grid[r][c] = { type: 'empty' };
    }
  }

  for (const o of obstacles) {
    grid[o.row][o.col].type = 'obstacle';
  }

  grid[food.row][food.col].type = state.foodEaten % 5 === 4 ? 'special-food' : 'food';

  for (let i = snake.length - 1; i >= 0; i--) {
    const s = snake[i];
    grid[s.row][s.col].type = i === 0 ? 'snake-head' : 'snake';
  }

  return grid;
}

export function placeFood(state: SnakeGameState): Position {
  const { gridSize, snake, obstacles } = state;
  const occupied = new Set<string>();
  for (const s of snake) { occupied.add(`${s.row},${s.col}`); }
  for (const o of obstacles) { occupied.add(`${o.row},${o.col}`); }

  const free: Position[] = [];
  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      if (!occupied.has(`${r},${c}`)) {
        free.push({ row: r, col: c });
      }
    }
  }

  if (free.length === 0) {
    return { row: -1, col: -1 };
  }

  return free[Math.floor(Math.random() * free.length)];
}

export function tick(state: SnakeGameState): SnakeGameState {
  if (state.status !== 'playing') {return state;}

  let s = { ...state, direction: state.nextDirection };

  const head = s.snake[0];
  let newHead: Position;

  switch (s.direction) {
    case 'up':    newHead = { row: head.row - 1, col: head.col }; break;
    case 'down':  newHead = { row: head.row + 1, col: head.col }; break;
    case 'left':  newHead = { row: head.row, col: head.col - 1 }; break;
    case 'right': newHead = { row: head.row, col: head.col + 1 }; break;
  }

  // Wrap mode
  if (s.wrapMode) {
    newHead = {
      row: ((newHead.row % s.gridSize) + s.gridSize) % s.gridSize,
      col: ((newHead.col % s.gridSize) + s.gridSize) % s.gridSize,
    };
  }

  // Wall collision
  if (!s.wrapMode && (newHead.row < 0 || newHead.row >= s.gridSize || newHead.col < 0 || newHead.col >= s.gridSize)) {
    return { ...s, status: 'lost' };
  }

  // Obstacle collision
  const hitObstacle = s.obstacles.some(o => o.row === newHead.row && o.col === newHead.col);
  if (hitObstacle) {
    return { ...s, status: 'lost' };
  }

  // Self collision
  const willEat = newHead.row === s.food.row && newHead.col === s.food.col;
  const bodySegments = willEat ? s.snake : s.snake.slice(1);
  const hitSelf = bodySegments.some(p => p.row === newHead.row && p.col === newHead.col);
  if (hitSelf) {
    return { ...s, status: 'lost' };
  }

  // Move snake
  const newSnake = [newHead, ...s.snake];
  if (!willEat) {
    newSnake.pop();
  }

  s = { ...s, snake: newSnake };

  let newFood = s.food;
  let newScore = s.score;
  let newLevel = s.level;
  let newFoodEaten = s.foodEaten;

  if (willEat) {
    const isSpecial = s.foodEaten % 5 === 4;
    newScore += isSpecial ? s.level * 50 : s.level * 10;
    newFoodEaten += 1;

    if (newFoodEaten % 5 === 0) {
      newLevel += 1;
    }

    newFood = placeFood(s);

    if (newFood.row === -1) {
      return { ...s, status: 'won' };
    }
  }

  s = { ...s, food: newFood, score: newScore, level: newLevel, foodEaten: newFoodEaten };
  s.grid = buildGrid(s);
  return s;
}

export function setDirection(state: SnakeGameState, dir: Direction): SnakeGameState {
  const opposites: Record<string, string> = { up: 'down', down: 'up', left: 'right', right: 'left' };
  if (opposites[dir] === state.direction) {return state;}
  return { ...state, nextDirection: dir };
}

export function togglePause(state: SnakeGameState): SnakeGameState {
  if (state.status === 'playing') {return { ...state, status: 'paused' };}
  if (state.status === 'paused') {return { ...state, status: 'playing' };}
  return state;
}

export function startGame(state: SnakeGameState): SnakeGameState {
  return { ...state, status: 'playing', time: 0 };
}

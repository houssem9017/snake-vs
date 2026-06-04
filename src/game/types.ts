export type Direction = 'up' | 'down' | 'left' | 'right';
export type Speed = 'slow' | 'medium' | 'fast' | 'insane';

export interface Position {
  row: number;
  col: number;
}

export interface SnakeGameState {
  grid: GridCell[][];
  snake: Position[];
  food: Position;
  direction: Direction;
  nextDirection: Direction;
  score: number;
  status: 'idle' | 'playing' | 'paused' | 'won' | 'lost';
  speed: Speed;
  gridSize: number;
  wrapMode: boolean;
  enableWalls: boolean;
  level: number;
  foodEaten: number;
  obstacles: Position[];
  time: number;
}

export interface GridCell {
  type: 'empty' | 'snake' | 'snake-head' | 'food' | 'special-food' | 'obstacle';
}

export interface HighScoreEntry {
  score: number;
  level: number;
  date: string;
}

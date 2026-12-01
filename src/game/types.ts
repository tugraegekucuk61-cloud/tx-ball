export type GameStatus =
  | 'TITLE_MENU'
  | 'PLAYING'
  | 'PAUSED'
  | 'LEVEL_COMPLETE'
  | 'VICTORY'
  | 'GAME_OVER';

export type PlayerMode = '1P' | '2P';
export type PlayerId = 1 | 2;

export type ThemeId = 'midnight' | 'cyber' | 'volcanic' | 'abyss';

export type BrickType = 'standard' | 'armored' | 'explosive';

export type BrickPaletteKey = '1' | '2' | '3' | '4' | '5' | 'A' | 'S' | 'E';

export type PowerUpType = 'WIDE' | 'MULTI' | 'FIRE' | 'SLOW' | 'LIFE';

export interface Brick {
  id: number;
  row: number;
  col: number;
  x: number;
  y: number;
  width: number;
  height: number;
  type: BrickType;
  paletteKey: BrickPaletteKey;
  hp: number;
  maxHp: number;
  color: string;
  highlightColor: string;
  hitFlash: number; // 0..1 visual flash timer
}

export interface BallTrailPoint {
  x: number;
  y: number;
}

export interface Ball {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  speed: number;
  stuckToPaddle: boolean;
  stuckOffsetX: number;
  ownerPaddle: PlayerId;
  lastHitBy: PlayerId;
  isFireball: boolean;
  trail: BallTrailPoint[];
}

export type HazardFireballType = 'yellow' | 'red';

export interface FallingFireball {
  id: number;
  variant: HazardFireballType;
  x: number;
  y: number;
  radius: number;
  vy: number;
  penalty: number;
  wobblePhase: number;
}

export interface Paddle {
  playerId: PlayerId;
  x: number; // left edge x
  y: number;
  width: number;
  baseWidth: number;
  height: number;
  speed: number;
  hitFlash: number;
  hazardFlash: number;
}

export interface PowerUpCapsule {
  id: number;
  type: PowerUpType;
  x: number;
  y: number;
  width: number;
  height: number;
  vy: number;
}

export interface Particle {
  x: number;
  y: number;
  z: number; // 3D height above deck
  vx: number;
  vy: number;
  vz: number;
  size: number;
  color: string;
  alpha: number;
  life: number;
  maxLife: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface ActiveEffectTimers {
  p1WideRemaining: number;
  p2WideRemaining: number;
  fireRemaining: number;
  slowRemaining: number;
}

export interface LevelDefinition {
  number: number;
  name: string;
  subtitle: string;
  rows: number;
  cols: number;
  ballSpeed: number;
  levelBonus: number;
  layout: string[];
}

export interface HudSnapshot {
  playerMode: PlayerMode;
  score: number;
  p1Score: number;
  p2Score: number;
  highScore: number;
  lives: number;
  levelNumber: number;
  totalLevels: number;
  levelName: string;
  levelBonus: number;
  brickRows: number;
  bricksRemaining: number;
  totalBricks: number;
  ballAttached: boolean;
  effects: ActiveEffectTimers;
}

export const CANVAS_WIDTH = 960;
export const CANVAS_HEIGHT = 600;
export const LIVES_PER_LEVEL = 3;
export const POINTS_PER_BRICK_HIT = 10;

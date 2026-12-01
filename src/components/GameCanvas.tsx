import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { buildLevelBricks, LEVELS } from '../game/levels';
import { soundEngine } from '../game/sound';
import { THEMES } from '../game/themes';
import { resolveBrickSwatch, ThreeArenaManager, toWorldX } from '../game/threeScene';
import {
  ActiveEffectTimers,
  Ball,
  Brick,
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  FallingFireball,
  FloatingText,
  GameStatus,
  HazardFireballType,
  HudSnapshot,
  LIVES_PER_LEVEL,
  Paddle,
  Particle,
  PlayerId,
  PlayerMode,
  POINTS_PER_BRICK_HIT,
  PowerUpCapsule,
  PowerUpType,
  ThemeId,
} from '../game/types';

interface GameCanvasProps {
  status: GameStatus;
  playerMode: PlayerMode;
  levelIndex: number;
  resetSignal: number;
  highScore: number;
  themeId: ThemeId;
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onLevelComplete: (score: number, p1Score: number, p2Score: number, livesLeft: number) => void;
  onVictory: (finalScore: number, p1Score: number, p2Score: number) => void;
  onGameOver: (finalScore: number, p1Score: number, p2Score: number) => void;
}

interface InternalEngineState {
  bricks: Brick[];
  totalBricksInLevel: number;
  balls: Ball[];
  paddles: Paddle[];
  capsules: PowerUpCapsule[];
  fallingFireballs: FallingFireball[];
  particles: Particle[];
  floatingTexts: FloatingText[];
  score: number;
  p1Score: number;
  p2Score: number;
  lives: number;
  effects: ActiveEffectTimers;
  shakeTime: number;
  nextBallId: number;
  nextCapsuleId: number;
  nextFireballId: number;
  fireballSpawnTimer: number;
  fireballParticleTimer: number;
}

const CAPSULE_TYPES: PowerUpType[] = ['WIDE', 'MULTI', 'FIRE', 'SLOW', 'LIFE'];

const CAPSULE_LABELS: Record<PowerUpType, { label: string; color: string }> = {
  WIDE: { label: 'GENİŞ', color: '#E0F2FE' },
  MULTI: { label: 'ÇOKLU', color: '#ECFDF5' },
  FIRE: { label: 'ATEŞ', color: '#FFFBEB' },
  SLOW: { label: 'YAVAŞ', color: '#EEF2FF' },
  LIFE: { label: '+1 HAK', color: '#FFF1F2' },
};

// Scratch vectors for zero-GC ray-plane mouse projection
const _ndc = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

export const GameCanvas: React.FC<GameCanvasProps> = ({
  status,
  playerMode,
  levelIndex,
  resetSignal,
  highScore,
  themeId,
  onHudUpdate,
  onLevelComplete,
  onVictory,
  onGameOver,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const arenaRef = useRef<ThreeArenaManager | null>(null);

  const keysRef = useRef<{
    left: boolean;
    right: boolean;
    a: boolean;
    d: boolean;
  }>({ left: false, right: false, a: false, d: false });

  const statusRef = useRef<GameStatus>(status);
  const playerModeRef = useRef<PlayerMode>(playerMode);
  const highScoreRef = useRef<number>(highScore);
  const levelIndexRef = useRef<number>(levelIndex);
  const themeIdRef = useRef<ThemeId>(themeId);

  statusRef.current = status;
  playerModeRef.current = playerMode;
  highScoreRef.current = highScore;
  levelIndexRef.current = levelIndex;
  themeIdRef.current = themeId;

  const callbacksRef = useRef({
    onHudUpdate,
    onLevelComplete,
    onVictory,
    onGameOver,
  });
  callbacksRef.current = {
    onHudUpdate,
    onLevelComplete,
    onVictory,
    onGameOver,
  };

  const engineRef = useRef<InternalEngineState | null>(null);
  const prevResetSignalRef = useRef<number>(resetSignal);
  const prevModeRef = useRef<PlayerMode>(playerMode);

  const createBallOnPaddle = (
    paddle: Paddle,
    speed: number,
    id: number
  ): Ball => ({
    id,
    x: paddle.x + paddle.width / 2,
    y: paddle.y - 9,
    vx: 0,
    vy: 0,
    radius: 8,
    speed,
    stuckToPaddle: true,
    stuckOffsetX: 0,
    ownerPaddle: paddle.playerId,
    lastHitBy: paddle.playerId,
    isFireball: false,
    trail: [],
  });

  const buildPaddles = (mode: PlayerMode): Paddle[] => {
    const basePaddleWidth = mode === '2P' ? 116 : 128;
    if (mode === '2P') {
      return [
        {
          playerId: 1,
          x: CANVAS_WIDTH * 0.68 - basePaddleWidth / 2,
          y: CANVAS_HEIGHT - 32,
          width: basePaddleWidth,
          baseWidth: basePaddleWidth,
          height: 16,
          speed: 700,
          hitFlash: 0,
          hazardFlash: 0,
        },
        {
          playerId: 2,
          x: CANVAS_WIDTH * 0.32 - basePaddleWidth / 2,
          y: CANVAS_HEIGHT - 60,
          width: basePaddleWidth,
          baseWidth: basePaddleWidth,
          height: 16,
          speed: 700,
          hitFlash: 0,
          hazardFlash: 0,
        },
      ];
    }

    return [
      {
        playerId: 1,
        x: (CANVAS_WIDTH - basePaddleWidth) / 2,
        y: CANVAS_HEIGHT - 36,
        width: basePaddleWidth,
        baseWidth: basePaddleWidth,
        height: 16,
        speed: 700,
        hitFlash: 0,
        hazardFlash: 0,
      },
    ];
  };

  const emitHud = () => {
    const eng = engineRef.current;
    if (!eng) return;
    const level = LEVELS[levelIndexRef.current] ?? LEVELS[0];
    callbacksRef.current.onHudUpdate({
      playerMode: playerModeRef.current,
      score: eng.score,
      p1Score: eng.p1Score,
      p2Score: eng.p2Score,
      highScore: Math.max(highScoreRef.current, eng.score),
      lives: eng.lives,
      levelNumber: level.number,
      totalLevels: LEVELS.length,
      levelName: level.name,
      levelBonus: level.levelBonus,
      brickRows: level.rows,
      bricksRemaining: eng.bricks.length,
      totalBricks: eng.totalBricksInLevel,
      ballAttached: eng.balls.some((b) => b.stuckToPaddle),
      effects: { ...eng.effects },
    });
  };

  const initLevelState = (
    lvlIdx: number,
    mode: PlayerMode,
    carryScore: number,
    carryP1: number,
    carryP2: number
  ) => {
    const level = LEVELS[lvlIdx] ?? LEVELS[0];
    const bricks = buildLevelBricks(level);
    const paddles = buildPaddles(mode);
    const balls = paddles.map((p, idx) =>
      createBallOnPaddle(p, level.ballSpeed, idx + 1)
    );

    engineRef.current = {
      bricks,
      totalBricksInLevel: bricks.length,
      balls,
      paddles,
      capsules: [],
      fallingFireballs: [],
      particles: [],
      floatingTexts: [],
      score: carryScore,
      p1Score: carryP1,
      p2Score: carryP2,
      lives: LIVES_PER_LEVEL,
      effects: {
        p1WideRemaining: 0,
        p2WideRemaining: 0,
        fireRemaining: 0,
        slowRemaining: 0,
      },
      shakeTime: 0,
      nextBallId: paddles.length + 1,
      nextCapsuleId: 1,
      nextFireballId: 1,
      fireballSpawnTimer: 4.5,
      fireballParticleTimer: 0,
    };

    emitHud();
  };

  // Re-initialize when levelIndex, resetSignal, or playerMode changes
  useEffect(() => {
    const isFreshRun =
      !engineRef.current ||
      resetSignal !== prevResetSignalRef.current ||
      playerMode !== prevModeRef.current;
    prevResetSignalRef.current = resetSignal;
    prevModeRef.current = playerMode;

    const carryScore = isFreshRun ? 0 : engineRef.current!.score;
    const carryP1 = isFreshRun ? 0 : engineRef.current!.p1Score;
    const carryP2 = isFreshRun ? 0 : engineRef.current!.p2Score;
    initLevelState(levelIndex, playerMode, carryScore, carryP1, carryP2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [levelIndex, resetSignal, playerMode]);

  const launchAttachedBalls = (targetOwner?: PlayerId) => {
    const eng = engineRef.current;
    if (!eng || statusRef.current !== 'PLAYING') return;

    let launched = false;
    for (const ball of eng.balls) {
      if (ball.stuckToPaddle && (!targetOwner || ball.ownerPaddle === targetOwner)) {
        const angle = Math.random() * 0.45 - 0.225;
        const effectiveSpeed =
          eng.effects.slowRemaining > 0 ? ball.speed * 0.72 : ball.speed;
        ball.vx = Math.sin(angle) * effectiveSpeed;
        ball.vy = -Math.cos(angle) * effectiveSpeed;
        ball.stuckToPaddle = false;
        launched = true;
      }
    }
    if (launched) {
      soundEngine.playPaddleHit();
      emitHud();
    }
  };

  // Keyboard listeners for 1P & 2P simultaneous control
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        keysRef.current.left = true;
      } else if (e.key === 'ArrowRight') {
        keysRef.current.right = true;
      } else if (e.key === 'a' || e.key === 'A') {
        keysRef.current.a = true;
      } else if (e.key === 'd' || e.key === 'D') {
        keysRef.current.d = true;
      } else if (e.key === ' ') {
        if (statusRef.current === 'PLAYING') {
          e.preventDefault();
          launchAttachedBalls();
        }
      } else if (e.key === 'ArrowUp') {
        if (statusRef.current === 'PLAYING') {
          e.preventDefault();
          launchAttachedBalls(1);
        }
      } else if (e.key === 'w' || e.key === 'W') {
        if (statusRef.current === 'PLAYING') {
          launchAttachedBalls(playerModeRef.current === '2P' ? 2 : 1);
        }
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') {
        keysRef.current.left = false;
      } else if (e.key === 'ArrowRight') {
        keysRef.current.right = false;
      } else if (e.key === 'a' || e.key === 'A') {
        keysRef.current.a = false;
      } else if (e.key === 'd' || e.key === 'D') {
        keysRef.current.d = false;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Mouse / Pointer control -> moves Player 1 paddle accurately on 3D arena plane
  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (statusRef.current !== 'PLAYING') return;
    const mount = mountRef.current;
    const arena = arenaRef.current;
    const eng = engineRef.current;
    if (!mount || !arena || !eng) return;

    const paddle1 = eng.paddles.find((p) => p.playerId === 1);
    if (!paddle1) return;

    const rect = mount.getBoundingClientRect();
    const ndcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    const ndcY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);

    // Raycast from 3D camera onto paddle plane (y = 0.24)
    _ndc.set(ndcX, ndcY, 0.5).unproject(arena.camera);
    _rayDir.copy(_ndc).sub(arena.camera.position).normalize();
    if (Math.abs(_rayDir.y) > 0.001) {
      const t = (0.24 - arena.camera.position.y) / _rayDir.y;
      const hitWorldX = arena.camera.position.x + _rayDir.x * t;
      const arenaX2d = (hitWorldX / 24 + 0.5) * CANVAS_WIDTH;
      paddle1.x = Math.max(
        12,
        Math.min(CANVAS_WIDTH - paddle1.width - 12, arenaX2d - paddle1.width / 2)
      );
    }
  };

  // Three.js Initialization + Main Continuous Physics/Render Loop
  useEffect(() => {
    const mount = mountRef.current;
    const overlayCanvas = overlayCanvasRef.current;
    if (!mount || !overlayCanvas) return;

    const initialTheme = THEMES[themeIdRef.current] ?? THEMES.midnight;
    const arena = new ThreeArenaManager(mount, initialTheme);
    arenaRef.current = arena;

    const overlayCtx = overlayCanvas.getContext('2d');
    const syncOverlaySize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = mount.clientWidth || 960;
      const h = mount.clientHeight || 600;
      overlayCanvas.width = w * dpr;
      overlayCanvas.height = h * dpr;
      arena.resize();
    };
    syncOverlaySize();

    const resizeObserver = new ResizeObserver(syncOverlaySize);
    resizeObserver.observe(mount);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
    };
    arena.renderer.domElement.addEventListener('webglcontextlost', handleContextLost);

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();
    let elapsedTime = 0;
    let hudSyncAccumulator = 0;

    const spawnParticles = (
      x: number,
      y: number,
      color: string,
      count: number = 10
    ) => {
      const eng = engineRef.current;
      if (!eng) return;
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const spd = 60 + Math.random() * 190;
        const life = 0.28 + Math.random() * 0.28;
        eng.particles.push({
          x,
          y,
          z: 0.28 + Math.random() * 0.22,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd,
          vz: 1.8 + Math.random() * 3.2,
          size: 3 + Math.random() * 3.5,
          color,
          alpha: 1,
          life,
          maxLife: life,
        });
      }
    };

    const spawnFloatingText = (x: number, y: number, text: string, color: string) => {
      const eng = engineRef.current;
      if (!eng) return;
      eng.floatingTexts.push({
        x,
        y,
        vy: -44,
        text,
        color,
        life: 0.78,
        maxLife: 0.78,
      });
    };

    const spawnFallingFireball = (x?: number, y?: number) => {
      const eng = engineRef.current;
      if (!eng) return;
      if (eng.fallingFireballs.length >= 4) return;

      const variant: HazardFireballType = Math.random() < 0.62 ? 'yellow' : 'red';
      const spawnX =
        typeof x === 'number'
          ? Math.max(32, Math.min(CANVAS_WIDTH - 32, x))
          : 44 + Math.random() * (CANVAS_WIDTH - 88);
      const spawnY = typeof y === 'number' ? y : 24;

      eng.fallingFireballs.push({
        id: eng.nextFireballId++,
        variant,
        x: spawnX,
        y: spawnY,
        radius: 13,
        vy: variant === 'yellow' ? 195 : 235,
        penalty: variant === 'yellow' ? 50 : 100,
        wobblePhase: Math.random() * Math.PI * 2,
      });
    };

    const maybeSpawnCapsule = (brick: Brick) => {
      const eng = engineRef.current;
      if (!eng) return;

      if (Math.random() <= 0.22) {
        const type = CAPSULE_TYPES[Math.floor(Math.random() * CAPSULE_TYPES.length)];
        eng.capsules.push({
          id: eng.nextCapsuleId++,
          type,
          x: brick.x + brick.width / 2 - 28,
          y: brick.y + brick.height / 2,
          width: 56,
          height: 18,
          vy: 155,
        });
      } else if (Math.random() <= 0.16) {
        spawnFallingFireball(brick.x + brick.width / 2, brick.y + brick.height / 2);
      }
    };

    const applyCapsule = (cap: PowerUpCapsule, catcher: Paddle) => {
      const eng = engineRef.current;
      if (!eng) return;
      soundEngine.playPowerUp();

      const centerX = catcher.x + catcher.width / 2;

      switch (cap.type) {
        case 'WIDE': {
          if (catcher.playerId === 1) eng.effects.p1WideRemaining = 12;
          else eng.effects.p2WideRemaining = 12;
          spawnFloatingText(centerX, catcher.y - 16, 'GENİŞ RAKET!', '#38BDF8');
          break;
        }
        case 'MULTI': {
          const sourceBall = eng.balls.find((b) => !b.stuckToPaddle) ?? eng.balls[0];
          if (sourceBall) {
            if (sourceBall.stuckToPaddle) {
              const effSpeed =
                eng.effects.slowRemaining > 0
                  ? sourceBall.speed * 0.72
                  : sourceBall.speed;
              sourceBall.vx = 90;
              sourceBall.vy = -effSpeed;
              sourceBall.stuckToPaddle = false;
            }
            const baseSpeed = Math.hypot(sourceBall.vx, sourceBall.vy) || sourceBall.speed;
            const angles = [-0.42, 0.42];
            for (const offset of angles) {
              if (eng.balls.length >= 6) break;
              const curAngle = Math.atan2(sourceBall.vy, sourceBall.vx);
              const newAngle = curAngle + offset;
              eng.balls.push({
                id: eng.nextBallId++,
                x: sourceBall.x,
                y: sourceBall.y,
                vx: Math.cos(newAngle) * baseSpeed,
                vy: Math.sin(newAngle) * baseSpeed,
                radius: sourceBall.radius,
                speed: sourceBall.speed,
                stuckToPaddle: false,
                stuckOffsetX: 0,
                ownerPaddle: catcher.playerId,
                lastHitBy: catcher.playerId,
                isFireball: eng.effects.fireRemaining > 0,
                trail: [],
              });
            }
          }
          spawnFloatingText(centerX, catcher.y - 16, 'ÇOKLU TOP!', '#34D399');
          break;
        }
        case 'FIRE': {
          eng.effects.fireRemaining = 9;
          for (const b of eng.balls) {
            b.isFireball = true;
          }
          spawnFloatingText(centerX, catcher.y - 16, 'ATEŞ TOPU!', '#FB923C');
          break;
        }
        case 'SLOW': {
          eng.effects.slowRemaining = 10;
          for (const b of eng.balls) {
            if (!b.stuckToPaddle) {
              const cur = Math.hypot(b.vx, b.vy);
              const target = b.speed * 0.72;
              if (cur > 0) {
                b.vx = (b.vx / cur) * target;
                b.vy = (b.vy / cur) * target;
              }
            }
          }
          spawnFloatingText(centerX, catcher.y - 16, 'YAVAŞ TOP', '#A5B4FC');
          break;
        }
        case 'LIFE': {
          eng.lives = Math.min(5, eng.lives + 1);
          spawnFloatingText(centerX, catcher.y - 16, '+1 HAK!', '#FDA4AF');
          break;
        }
      }
      emitHud();
    };

    const damageBrick = (
      brick: Brick,
      creditedPlayer: PlayerId,
      isExplosionChain: boolean = false
    ) => {
      const eng = engineRef.current;
      if (!eng) return;

      // Award +10 points every time a brick is hit
      eng.score += POINTS_PER_BRICK_HIT;
      if (creditedPlayer === 1) eng.p1Score += POINTS_PER_BRICK_HIT;
      else eng.p2Score += POINTS_PER_BRICK_HIT;

      brick.hp -= 1;
      brick.hitFlash = 0.1;

      const cx = brick.x + brick.width / 2;
      const cy = brick.y + brick.height / 2;
      spawnFloatingText(
        cx,
        cy,
        `+${POINTS_PER_BRICK_HIT}`,
        creditedPlayer === 2 && playerModeRef.current === '2P' ? '#67E8F9' : '#FDE047'
      );

      if (brick.hp <= 0) {
        eng.bricks = eng.bricks.filter((b) => b.id !== brick.id);
        const activeTheme = THEMES[themeIdRef.current] ?? THEMES.midnight;
        const swatch = resolveBrickSwatch(brick, activeTheme);
        spawnParticles(cx, cy, swatch.color, brick.type === 'explosive' ? 22 : 12);

        if (brick.type === 'explosive') {
          if (!isExplosionChain) {
            soundEngine.playExplosion();
          }
          eng.shakeTime = 0.18;
          const blastRadius = 92;
          const neighbors = [...eng.bricks].filter((other) => {
            const ox = other.x + other.width / 2;
            const oy = other.y + other.height / 2;
            return Math.hypot(ox - cx, oy - cy) <= blastRadius;
          });
          for (const nb of neighbors) {
            if (eng.bricks.some((b) => b.id === nb.id)) {
              damageBrick(nb, creditedPlayer, true);
            }
          }
        } else if (!isExplosionChain) {
          soundEngine.playBrickHit(false);
        }

        maybeSpawnCapsule(brick);
      } else {
        if (!isExplosionChain) {
          soundEngine.playBrickHit(true);
        }
        spawnParticles(cx, cy, '#CBD5E1', 6);
      }
    };

    const stepPhysics = (dt: number) => {
      const eng = engineRef.current;
      if (!eng) return;

      if (eng.shakeTime > 0) eng.shakeTime = Math.max(0, eng.shakeTime - dt);

      for (const p of eng.paddles) {
        if (p.hitFlash > 0) p.hitFlash = Math.max(0, p.hitFlash - dt);
        if (p.hazardFlash > 0) p.hazardFlash = Math.max(0, p.hazardFlash - dt);
      }

      for (const br of eng.bricks) {
        if (br.hitFlash > 0) br.hitFlash = Math.max(0, br.hitFlash - dt);
      }

      if (eng.effects.p1WideRemaining > 0) {
        eng.effects.p1WideRemaining = Math.max(0, eng.effects.p1WideRemaining - dt);
      }
      if (eng.effects.p2WideRemaining > 0) {
        eng.effects.p2WideRemaining = Math.max(0, eng.effects.p2WideRemaining - dt);
      }

      // Smoothly enlarge paddle(s) while falling fireballs are on screen
      const hazardBonusWidth = eng.fallingFireballs.length > 0 ? 36 : 0;
      for (const p of eng.paddles) {
        const wideActive =
          p.playerId === 1
            ? eng.effects.p1WideRemaining > 0
            : eng.effects.p2WideRemaining > 0;
        const baseTarget = wideActive ? p.baseWidth + 58 : p.baseWidth;
        const targetWidth = baseTarget + hazardBonusWidth;

        if (Math.abs(p.width - targetWidth) > 0.5) {
          const cx = p.x + p.width / 2;
          const step = 240 * dt;
          if (p.width < targetWidth) {
            p.width = Math.min(targetWidth, p.width + step);
          } else {
            p.width = Math.max(targetWidth, p.width - step);
          }
          p.x = Math.max(
            12,
            Math.min(CANVAS_WIDTH - p.width - 12, cx - p.width / 2)
          );
        }
      }

      if (eng.effects.fireRemaining > 0) {
        eng.effects.fireRemaining = Math.max(0, eng.effects.fireRemaining - dt);
        if (eng.effects.fireRemaining === 0) {
          for (const b of eng.balls) b.isFireball = false;
        }
      }

      if (eng.effects.slowRemaining > 0) {
        eng.effects.slowRemaining = Math.max(0, eng.effects.slowRemaining - dt);
        if (eng.effects.slowRemaining === 0) {
          for (const b of eng.balls) {
            if (!b.stuckToPaddle) {
              const cur = Math.hypot(b.vx, b.vy);
              if (cur > 0) {
                b.vx = (b.vx / cur) * b.speed;
                b.vy = (b.vy / cur) * b.speed;
              }
            }
          }
        }
      }

      // Periodic falling fireball spawn while at least one ball is launched
      const hasLaunchedBall = eng.balls.some((b) => !b.stuckToPaddle);
      if (hasLaunchedBall) {
        eng.fireballSpawnTimer -= dt;
        if (eng.fireballSpawnTimer <= 0) {
          eng.fireballSpawnTimer = 5.2 + Math.random() * 2.5;
          spawnFallingFireball();
        }
      }

      // Keyboard paddle movement (1P: Arrows OR A/D; 2P: P1=Arrows, P2=A/D)
      const p1 = eng.paddles.find((p) => p.playerId === 1);
      const p2 = eng.paddles.find((p) => p.playerId === 2);

      if (p1) {
        const p1Dir =
          playerModeRef.current === '1P'
            ? (keysRef.current.right || keysRef.current.d ? 1 : 0) -
              (keysRef.current.left || keysRef.current.a ? 1 : 0)
            : (keysRef.current.right ? 1 : 0) - (keysRef.current.left ? 1 : 0);
        if (p1Dir !== 0) {
          p1.x = Math.max(
            12,
            Math.min(CANVAS_WIDTH - p1.width - 12, p1.x + p1Dir * p1.speed * dt)
          );
        }
      }

      if (p2) {
        const p2Dir = (keysRef.current.d ? 1 : 0) - (keysRef.current.a ? 1 : 0);
        if (p2Dir !== 0) {
          p2.x = Math.max(
            12,
            Math.min(CANVAS_WIDTH - p2.width - 12, p2.x + p2Dir * p2.speed * dt)
          );
        }
      }

      // Balls movement & sub-stepped collisions
      const survivingBalls: Ball[] = [];
      let scoreOrLivesChanged = false;

      for (const ball of eng.balls) {
        if (ball.stuckToPaddle) {
          const owner =
            eng.paddles.find((p) => p.playerId === ball.ownerPaddle) ?? eng.paddles[0];
          if (owner) {
            ball.x = owner.x + owner.width / 2 + ball.stuckOffsetX;
            ball.y = owner.y - ball.radius - 1;
          }
          ball.trail = [];
          survivingBalls.push(ball);
          continue;
        }

        ball.trail.push({ x: ball.x, y: ball.y });
        if (ball.trail.length > 6) ball.trail.shift();

        const moveDist = Math.hypot(ball.vx, ball.vy) * dt;
        const subSteps = Math.max(1, Math.ceil(moveDist / (ball.radius * 0.55)));
        const subDt = dt / subSteps;

        for (let s = 0; s < subSteps; s++) {
          ball.x += ball.vx * subDt;
          ball.y += ball.vy * subDt;

          // Left / Right walls
          if (ball.x - ball.radius <= 0) {
            ball.x = ball.radius;
            ball.vx = Math.abs(ball.vx);
            soundEngine.playWallHit();
          } else if (ball.x + ball.radius >= CANVAS_WIDTH) {
            ball.x = CANVAS_WIDTH - ball.radius;
            ball.vx = -Math.abs(ball.vx);
            soundEngine.playWallHit();
          }

          // Top wall
          if (ball.y - ball.radius <= 0) {
            ball.y = ball.radius;
            ball.vy = Math.abs(ball.vy);
            soundEngine.playWallHit();
          }

          // Paddle collision (check all active paddles when ball moves downward)
          if (ball.vy > 0) {
            for (const paddle of eng.paddles) {
              if (
                ball.x + ball.radius >= paddle.x &&
                ball.x - ball.radius <= paddle.x + paddle.width &&
                ball.y + ball.radius >= paddle.y &&
                ball.y - ball.radius <= paddle.y + paddle.height
              ) {
                ball.y = paddle.y - ball.radius;
                const hitRatio =
                  (ball.x - (paddle.x + paddle.width / 2)) / (paddle.width / 2);
                const clampedRatio = Math.max(-1, Math.min(1, hitRatio));
                const bounceAngle = clampedRatio * (Math.PI * 0.36);

                const currentSpeed = Math.hypot(ball.vx, ball.vy) || ball.speed;
                ball.vx = Math.sin(bounceAngle) * currentSpeed;
                ball.vy = -Math.cos(bounceAngle) * currentSpeed;
                ball.lastHitBy = paddle.playerId;

                paddle.hitFlash = 0.09;
                soundEngine.playPaddleHit();
                break;
              }
            }
          }

          // Brick collisions
          for (let i = 0; i < eng.bricks.length; i++) {
            const brick = eng.bricks[i];
            const closestX = Math.max(brick.x, Math.min(ball.x, brick.x + brick.width));
            const closestY = Math.max(brick.y, Math.min(ball.y, brick.y + brick.height));
            const dx = ball.x - closestX;
            const dy = ball.y - closestY;

            if (dx * dx + dy * dy <= ball.radius * ball.radius) {
              const willDestroy = brick.hp <= 1;
              if (!(ball.isFireball && willDestroy)) {
                const overlapLeft = ball.x + ball.radius - brick.x;
                const overlapRight = brick.x + brick.width - (ball.x - ball.radius);
                const overlapTop = ball.y + ball.radius - brick.y;
                const overlapBottom = brick.y + brick.height - (ball.y - ball.radius);
                const minOverlapX = Math.min(overlapLeft, overlapRight);
                const minOverlapY = Math.min(overlapTop, overlapBottom);

                if (minOverlapX < minOverlapY) {
                  ball.vx = -ball.vx;
                } else {
                  ball.vy = -ball.vy;
                }

                const speed = Math.hypot(ball.vx, ball.vy);
                const minVy = speed * 0.22;
                if (Math.abs(ball.vy) < minVy) {
                  ball.vy = ball.vy >= 0 ? minVy : -minVy;
                  const newVxMag = Math.sqrt(
                    Math.max(0, speed * speed - ball.vy * ball.vy)
                  );
                  ball.vx = ball.vx >= 0 ? newVxMag : -newVxMag;
                }
              }

              damageBrick(brick, ball.lastHitBy, false);
              scoreOrLivesChanged = true;
              break;
            }
          }
        }

        if (ball.y - ball.radius <= CANVAS_HEIGHT + 12) {
          survivingBalls.push(ball);
        }
      }

      eng.balls = survivingBalls;

      // Falling capsules
      const nextCapsules: PowerUpCapsule[] = [];
      for (const cap of eng.capsules) {
        cap.y += cap.vy * dt;

        let caughtBy: Paddle | null = null;
        for (const paddle of eng.paddles) {
          const hitsPaddle =
            cap.x + cap.width >= paddle.x &&
            cap.x <= paddle.x + paddle.width &&
            cap.y + cap.height >= paddle.y &&
            cap.y <= paddle.y + paddle.height;
          if (hitsPaddle) {
            caughtBy = paddle;
            break;
          }
        }

        if (caughtBy) {
          applyCapsule(cap, caughtBy);
          scoreOrLivesChanged = true;
        } else if (cap.y <= CANVAS_HEIGHT + 24) {
          nextCapsules.push(cap);
        }
      }
      eng.capsules = nextCapsules;

      // Falling hazard fireballs (Yellow -50 / Red -100) + rising 3D flame sparks
      eng.fireballParticleTimer -= dt;
      const emitFireSparks = eng.fireballParticleTimer <= 0;
      if (emitFireSparks) {
        eng.fireballParticleTimer = 0.045;
      }

      const nextFireballs: FallingFireball[] = [];
      for (const fb of eng.fallingFireballs) {
        fb.y += fb.vy * dt;

        if (emitFireSparks) {
          const isYellow = fb.variant === 'yellow';
          const sparkColors = isYellow
            ? ['#FEF08A', '#FACC15', '#FB923C']
            : ['#FECACA', '#EF4444', '#DC2626'];
          const life = 0.24 + Math.random() * 0.18;
          eng.particles.push({
            x: fb.x + (Math.random() - 0.5) * fb.radius * 1.1,
            y: fb.y - fb.radius * 0.6,
            z: 0.45 + Math.random() * 0.2,
            vx: (Math.random() - 0.5) * 45,
            vy: -45 - Math.random() * 65,
            vz: 1.5 + Math.random() * 1.8,
            size: 2.8 + Math.random() * 2.5,
            color: sparkColors[Math.floor(Math.random() * sparkColors.length)],
            alpha: 1,
            life,
            maxLife: life,
          });
        }

        let hitPaddle: Paddle | null = null;
        for (const paddle of eng.paddles) {
          const closestX = Math.max(paddle.x, Math.min(fb.x, paddle.x + paddle.width));
          const closestY = Math.max(paddle.y, Math.min(fb.y, paddle.y + paddle.height));
          const dx = fb.x - closestX;
          const dy = fb.y - closestY;
          if (dx * dx + dy * dy <= fb.radius * fb.radius) {
            hitPaddle = paddle;
            break;
          }
        }

        if (hitPaddle) {
          eng.score -= fb.penalty;
          if (hitPaddle.playerId === 1) eng.p1Score -= fb.penalty;
          else eng.p2Score -= fb.penalty;

          hitPaddle.hazardFlash = 0.24;
          eng.shakeTime = Math.max(eng.shakeTime, 0.14);
          soundEngine.playHazardHit();

          const isYellow = fb.variant === 'yellow';
          spawnParticles(fb.x, hitPaddle.y, isYellow ? '#FACC15' : '#EF4444', 18);
          spawnFloatingText(
            fb.x,
            hitPaddle.y - 18,
            `-${fb.penalty}`,
            isYellow ? '#FACC15' : '#FCA5A5'
          );
          scoreOrLivesChanged = true;
        } else if (fb.y - fb.radius <= CANVAS_HEIGHT + 24) {
          nextFireballs.push(fb);
        }
      }
      eng.fallingFireballs = nextFireballs;

      // 3D Particles & floating text
      eng.particles = eng.particles.filter((p) => {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.vz -= 8.5 * dt;
        if (p.z < 0.08) {
          p.z = 0.08;
          p.vz = Math.abs(p.vz) * 0.45;
        }
        p.life -= dt;
        p.alpha = p.life / p.maxLife;
        return p.life > 0;
      });

      eng.floatingTexts = eng.floatingTexts.filter((ft) => {
        ft.y += ft.vy * dt;
        ft.life -= dt;
        return ft.life > 0;
      });

      // Check Level Win (all bricks cleared!)
      if (eng.bricks.length === 0) {
        const clearedLevel = LEVELS[levelIndexRef.current] ?? LEVELS[0];
        const bonus = clearedLevel.levelBonus;
        eng.score += bonus;
        if (playerModeRef.current === '2P') {
          const halfBonus = Math.floor(bonus / 2);
          const remainder = bonus - halfBonus * 2;
          eng.p1Score += halfBonus + remainder;
          eng.p2Score += halfBonus;
        } else {
          eng.p1Score += bonus;
        }

        emitHud();
        if (levelIndexRef.current >= LEVELS.length - 1) {
          soundEngine.playVictory();
          callbacksRef.current.onVictory(eng.score, eng.p1Score, eng.p2Score);
        } else {
          soundEngine.playLevelClear();
          callbacksRef.current.onLevelComplete(
            eng.score,
            eng.p1Score,
            eng.p2Score,
            eng.lives
          );
        }
        return;
      }

      // Check Life Lost (all balls dropped)
      if (eng.balls.length === 0) {
        eng.lives -= 1;
        scoreOrLivesChanged = true;

        if (eng.lives <= 0) {
          soundEngine.playGameOver();
          emitHud();
          callbacksRef.current.onGameOver(eng.score, eng.p1Score, eng.p2Score);
          return;
        } else {
          soundEngine.playLifeLost();
          const level = LEVELS[levelIndexRef.current] ?? LEVELS[0];
          for (const p of eng.paddles) {
            const cx = p.x + p.width / 2;
            p.width = p.baseWidth;
            p.x = Math.max(12, Math.min(CANVAS_WIDTH - p.width - 12, cx - p.width / 2));
          }
          eng.effects = {
            p1WideRemaining: 0,
            p2WideRemaining: 0,
            fireRemaining: 0,
            slowRemaining: 0,
          };
          eng.capsules = [];
          eng.fallingFireballs = [];
          eng.fireballSpawnTimer = 4.5;
          eng.balls = eng.paddles.map((p) =>
            createBallOnPaddle(p, level.ballSpeed, eng.nextBallId++)
          );
        }
      }

      hudSyncAccumulator += dt;
      if (scoreOrLivesChanged || hudSyncAccumulator >= 0.25) {
        hudSyncAccumulator = 0;
        emitHud();
      }
    };

    const drawProjectedOverlay = () => {
      if (!overlayCtx) return;
      const eng = engineRef.current;
      if (!eng) return;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const wPx = overlayCanvas.width / dpr;
      const hPx = overlayCanvas.height / dpr;

      overlayCtx.save();
      overlayCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      overlayCtx.clearRect(0, 0, wPx, hPx);

      // 1. Paddle labels in 2P mode ("O1" / "O2")
      if (playerModeRef.current === '2P') {
        for (const paddle of eng.paddles) {
          const pt = arena.projectToCanvas(
            paddle.x + paddle.width / 2,
            paddle.y + paddle.height / 2,
            0.55,
            wPx,
            hPx
          );
          overlayCtx.font = '700 10px "JetBrains Mono", monospace';
          overlayCtx.textAlign = 'center';
          overlayCtx.textBaseline = 'middle';
          overlayCtx.fillStyle = '#020617';
          overlayCtx.fillText(`O${paddle.playerId}`, pt.x + 1, pt.y + 1);
          overlayCtx.fillStyle = paddle.playerId === 1 ? '#FCD34D' : '#67E8F9';
          overlayCtx.fillText(`O${paddle.playerId}`, pt.x, pt.y);
        }
      }

      // 2. Capsule power-up labels
      for (const cap of eng.capsules) {
        const pt = arena.projectToCanvas(
          cap.x + cap.width / 2,
          cap.y + cap.height / 2,
          0.78,
          wPx,
          hPx
        );
        const info = CAPSULE_LABELS[cap.type];
        overlayCtx.font = '700 10px "JetBrains Mono", monospace';
        overlayCtx.textAlign = 'center';
        overlayCtx.textBaseline = 'middle';
        overlayCtx.fillStyle = '#020617';
        overlayCtx.fillText(info.label, pt.x + 1, pt.y + 1);
        overlayCtx.fillStyle = info.color;
        overlayCtx.fillText(info.label, pt.x, pt.y);
      }

      // 3. Falling Hazard Fireball penalty tags (-50 / -100)
      for (const fb of eng.fallingFireballs) {
        const pt = arena.projectToCanvas(fb.x, fb.y, 0.92, wPx, hPx);
        overlayCtx.font = '700 11px "JetBrains Mono", monospace';
        overlayCtx.textAlign = 'center';
        overlayCtx.textBaseline = 'middle';
        overlayCtx.fillStyle = '#020617';
        overlayCtx.fillText(`-${fb.penalty}`, pt.x + 1, pt.y + 1);
        overlayCtx.fillStyle = fb.variant === 'yellow' ? '#FEF08A' : '#FECACA';
        overlayCtx.fillText(`-${fb.penalty}`, pt.x, pt.y);
      }

      // 4. Floating +10 / -50 / -100 / Power-up texts
      for (const ft of eng.floatingTexts) {
        const progress = 1 - ft.life / ft.maxLife;
        const alpha = progress < 0.7 ? 1 : Math.max(0, 1 - (progress - 0.7) / 0.3);
        const pt = arena.projectToCanvas(ft.x, ft.y, 0.85, wPx, hPx);
        overlayCtx.save();
        overlayCtx.globalAlpha = alpha;
        overlayCtx.font = '700 13px "JetBrains Mono", monospace';
        overlayCtx.textAlign = 'center';
        overlayCtx.textBaseline = 'middle';
        overlayCtx.fillStyle = '#020617';
        overlayCtx.fillText(ft.text, pt.x + 1, pt.y + 1);
        overlayCtx.fillStyle = ft.color;
        overlayCtx.fillText(ft.text, pt.x, pt.y);
        overlayCtx.restore();
      }

      overlayCtx.restore();
    };

    const afterDraw = (cb: () => void) => {
      const gl = arena.renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
      const now = performance.now();
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(0.033, Math.max(0.001, rawDt));
      elapsedTime += dt;

      if (statusRef.current === 'PLAYING') {
        stepPhysics(dt);
      }

      const eng = engineRef.current;
      if (eng) {
        const activeTheme = THEMES[themeIdRef.current] ?? THEMES.midnight;
        arena.syncAndRender({
          bricks: eng.bricks,
          balls: eng.balls,
          paddles: eng.paddles,
          capsules: eng.capsules,
          fallingFireballs: eng.fallingFireballs,
          particles: eng.particles,
          shakeTime: eng.shakeTime,
          p1WideActive: eng.effects.p1WideRemaining > 0,
          p2WideActive: eng.effects.p2WideRemaining > 0,
          isSlowActive: eng.effects.slowRemaining > 0,
          isHazardExpanded: eng.fallingFireballs.length > 0,
          theme: activeTheme,
          elapsedTime,
        });
        drawProjectedOverlay();
      }

      if (arena.isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (arena.isSoftwareGl) {
      tick();
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      arena.renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      arena.dispose();
      arenaRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Avoid unused import warning if toWorldX isn't needed directly here
  void toWorldX;

  return (
    <div
      onPointerMove={handlePointerMove}
      onClick={() => launchAttachedBalls(1)}
      className="relative w-full h-full cursor-crosshair touch-none select-none"
      aria-label="3D Tuğla Kıran DX Oyun Alanı"
    >
      <div ref={mountRef} className="w-full h-full" />
      <canvas
        ref={overlayCanvasRef}
        className="pointer-events-none absolute inset-0 w-full h-full"
      />
    </div>
  );
};

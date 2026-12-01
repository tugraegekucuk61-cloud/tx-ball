import { useCallback, useEffect, useState } from 'react';
import {
  Heart,
  Palette,
  Pause,
  Play,
  RotateCcw,
  Trophy,
  User,
  Users,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { GameCanvas } from './components/GameCanvas';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton, PWALaunchModals } from './components/PWAInstallUI';
import { getLevelBonus, LEVELS } from './game/levels';
import { soundEngine } from './game/sound';
import { THEME_LIST, THEMES } from './game/themes';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  GameStatus,
  HudSnapshot,
  LIVES_PER_LEVEL,
  PlayerMode,
  ThemeId,
} from './game/types';

const HIGH_SCORE_KEY = 'tugla_kiran_dx_high_score';
const THEME_STORAGE_KEY = 'tugla_kiran_dx_theme';

const THEME_SHELL_BG: Record<ThemeId, string> = {
  midnight: 'bg-[#0A0F1E]',
  cyber: 'bg-[#090414]',
  volcanic: 'bg-[#130907]',
  abyss: 'bg-[#04131D]',
};

const THEME_SWATCH_CLASS: Record<ThemeId, string> = {
  midnight: 'bg-amber-400',
  cyber: 'bg-cyan-400',
  volcanic: 'bg-orange-500',
  abyss: 'bg-teal-400',
};

function loadHighScore(): number {
  try {
    const raw = localStorage.getItem(HIGH_SCORE_KEY);
    const parsed = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(score: number) {
  try {
    localStorage.setItem(HIGH_SCORE_KEY, String(score));
  } catch {
    // Ignore storage errors
  }
}

function loadTheme(): ThemeId {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw === 'midnight' || raw === 'cyber' || raw === 'volcanic' || raw === 'abyss') {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return 'midnight';
}

function saveTheme(themeId: ThemeId) {
  try {
    localStorage.setItem(THEME_STORAGE_KEY, themeId);
  } catch {
    // Ignore storage errors
  }
}

export default function App() {
  const [status, setStatus] = useState<GameStatus>('TITLE_MENU');
  const [playerMode, setPlayerMode] = useState<PlayerMode>('1P');
  const [startLevelNumber, setStartLevelNumber] = useState<number>(1);
  const [levelIndex, setLevelIndex] = useState<number>(0);
  const [resetSignal, setResetSignal] = useState<number>(0);
  const [muted, setMuted] = useState<boolean>(false);
  const [themeId, setThemeId] = useState<ThemeId>(() => loadTheme());
  const [highScore, setHighScore] = useState<number>(() => loadHighScore());
  const [isNewRecord, setIsNewRecord] = useState<boolean>(false);
  const pwa = usePWAInstall();

  const [hud, setHud] = useState<HudSnapshot>({
    playerMode: '1P',
    score: 0,
    p1Score: 0,
    p2Score: 0,
    highScore: loadHighScore(),
    lives: LIVES_PER_LEVEL,
    levelNumber: 1,
    totalLevels: LEVELS.length,
    levelName: LEVELS[0].name,
    levelBonus: LEVELS[0].levelBonus,
    brickRows: LEVELS[0].rows,
    bricksRemaining: 0,
    totalBricks: 0,
    ballAttached: true,
    effects: {
      p1WideRemaining: 0,
      p2WideRemaining: 0,
      fireRemaining: 0,
      slowRemaining: 0,
    },
  });

  const syncHighScore = useCallback(
    (score: number) => {
      if (score > highScore) {
        setHighScore(score);
        setIsNewRecord(true);
        saveHighScore(score);
      }
    },
    [highScore]
  );

  const handleHudUpdate = useCallback(
    (snapshot: HudSnapshot) => {
      setHud(snapshot);
      if (snapshot.score > highScore) {
        setHighScore(snapshot.score);
        setIsNewRecord(true);
        saveHighScore(snapshot.score);
      }
    },
    [highScore]
  );

  const handleStartGame = useCallback(() => {
    setIsNewRecord(false);
    setLevelIndex(Math.max(0, Math.min(LEVELS.length - 1, startLevelNumber - 1)));
    setResetSignal((n) => n + 1);
    setStatus('PLAYING');
  }, [startLevelNumber]);

  const handleChangeStartLevel = useCallback((nextNum: number) => {
    const clamped = Math.max(1, Math.min(LEVELS.length, nextNum));
    setStartLevelNumber(clamped);
    setLevelIndex(clamped - 1);
    setResetSignal((n) => n + 1);
  }, []);

  const handleSelectMode = useCallback((mode: PlayerMode) => {
    setPlayerMode(mode);
    setResetSignal((n) => n + 1);
  }, []);

  const handleNextLevel = useCallback(() => {
    setLevelIndex((prev) => Math.min(LEVELS.length - 1, prev + 1));
    setStatus('PLAYING');
  }, []);

  const handleLevelComplete = useCallback(
    (score: number) => {
      syncHighScore(score);
      setStatus('LEVEL_COMPLETE');
    },
    [syncHighScore]
  );

  const handleVictory = useCallback(
    (finalScore: number) => {
      syncHighScore(finalScore);
      setStatus('VICTORY');
    },
    [syncHighScore]
  );

  const handleGameOver = useCallback(
    (finalScore: number) => {
      syncHighScore(finalScore);
      setStatus('GAME_OVER');
    },
    [syncHighScore]
  );

  const togglePause = useCallback(() => {
    setStatus((prev) => {
      if (prev === 'PLAYING') return 'PAUSED';
      if (prev === 'PAUSED') return 'PLAYING';
      return prev;
    });
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  }, []);

  const handleSelectTheme = useCallback((nextTheme: ThemeId) => {
    setThemeId(nextTheme);
    saveTheme(nextTheme);
  }, []);

  // Global keyboard shortcuts (Pause / Mute / Enter to continue)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (pwa.showIOSGuide || pwa.showAndroidPrompt) {
        if (e.key === 'Escape') {
          pwa.dismissIOSGuide();
          pwa.dismissAndroidPrompt();
        }
        return;
      }
      if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') {
        if (status === 'PLAYING' || status === 'PAUSED') {
          e.preventDefault();
          togglePause();
        }
      } else if (e.key === 'm' || e.key === 'M') {
        toggleMute();
      } else if (e.key === 'Enter') {
        if (status === 'TITLE_MENU' || status === 'VICTORY' || status === 'GAME_OVER') {
          e.preventDefault();
          handleStartGame();
        } else if (status === 'LEVEL_COMPLETE') {
          e.preventDefault();
          handleNextLevel();
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [status, togglePause, toggleMute, handleStartGame, handleNextLevel, pwa]);

  const nextLevelDef = LEVELS[Math.min(LEVELS.length - 1, levelIndex + 1)];

  const activeEffectsList: { label: string; seconds: number; colorClass: string }[] = [];
  if (hud.effects.p1WideRemaining > 0) {
    activeEffectsList.push({
      label: playerMode === '2P' ? 'O1 Geniş' : 'Geniş Raket',
      seconds: Math.ceil(hud.effects.p1WideRemaining),
      colorClass: 'text-sky-400',
    });
  }
  if (hud.effects.p2WideRemaining > 0) {
    activeEffectsList.push({
      label: 'O2 Geniş',
      seconds: Math.ceil(hud.effects.p2WideRemaining),
      colorClass: 'text-cyan-300',
    });
  }
  if (hud.effects.fireRemaining > 0) {
    activeEffectsList.push({
      label: 'Ateş Topu',
      seconds: Math.ceil(hud.effects.fireRemaining),
      colorClass: 'text-amber-400',
    });
  }
  if (hud.effects.slowRemaining > 0) {
    activeEffectsList.push({
      label: 'Yavaş Top',
      seconds: Math.ceil(hud.effects.slowRemaining),
      colorClass: 'text-indigo-400',
    });
  }

  const activeTheme = THEMES[themeId];

  const twoPlayerLeader =
    hud.p1Score === hud.p2Score
      ? 'Berabere!'
      : hud.p1Score > hud.p2Score
        ? '1. Oyuncu Önde!'
        : '2. Oyuncu Önde!';

  return (
    <div
      className={`min-h-screen w-full ${THEME_SHELL_BG[themeId]} text-slate-100 flex flex-col items-center justify-between px-4 py-3 md:px-8 md:py-4 transition-colors duration-300`}
    >
      {/* Unobtrusive Top HUD Bar */}
      <header className="w-full max-w-[1040px] flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-800/80">
        <div className="flex items-baseline gap-3 shrink-0">
          <h1 className="font-[family-name:var(--font-display)] text-lg md:text-xl font-bold tracking-tight text-white whitespace-nowrap">
            Tuğla Kıran 3D
          </h1>
          <span className="hidden sm:inline text-xs text-slate-400 whitespace-nowrap">
            Seviye {hud.levelNumber}/{hud.totalLevels} · +{hud.levelBonus} Bonus · {hud.brickRows} Sıra ·{' '}
            {playerMode === '2P' ? '2 Oyuncu' : '1 Oyuncu'}
          </span>
        </div>

        {/* Clean Unboxed Tabular Metrics */}
        <div className="flex items-center gap-4 md:gap-6 text-sm">
          {playerMode === '2P' && (
            <>
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs text-amber-300/90">O1</span>
                <span
                  className={`font-mono tabular-nums font-bold text-sm md:text-base ${
                    hud.p1Score < 0 ? 'text-rose-400' : 'text-amber-400'
                  }`}
                >
                  {hud.p1Score}
                </span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-xs text-cyan-300/90">O2</span>
                <span
                  className={`font-mono tabular-nums font-bold text-sm md:text-base ${
                    hud.p2Score < 0 ? 'text-rose-400' : 'text-cyan-400'
                  }`}
                >
                  {hud.p2Score}
                </span>
              </div>
            </>
          )}

          <div className="flex items-baseline gap-2">
            <span className="text-xs text-slate-400">
              {playerMode === '2P' ? 'Toplam' : 'Puan'}
            </span>
            <span
              className={`font-mono tabular-nums font-bold text-base md:text-lg ${
                hud.score < 0 ? 'text-rose-400' : 'text-amber-400'
              }`}
            >
              {hud.score}
            </span>
          </div>

          <div className="hidden sm:flex items-baseline gap-2">
            <span className="text-xs text-slate-400">Rekor</span>
            <span className="font-mono tabular-nums font-semibold text-base text-slate-200">
              {highScore}
            </span>
          </div>

          <div className="flex items-center gap-2" aria-label={`Kalan hak: ${hud.lives}`}>
            <span className="text-xs text-slate-400">Hak</span>
            <div className="flex items-center gap-1">
              {Array.from({ length: Math.max(LIVES_PER_LEVEL, hud.lives) }).map((_, i) => (
                <Heart
                  key={i}
                  className={`w-4 h-4 transition-colors duration-150 ${
                    i < hud.lives
                      ? 'text-rose-500 fill-rose-500'
                      : 'text-slate-700 fill-transparent'
                  }`}
                />
              ))}
            </div>
            <span className="font-mono tabular-nums text-xs font-semibold text-slate-300">
              {hud.lives}
            </span>
          </div>
        </div>

        {/* Functional Controls */}
        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton
            isInstallable={pwa.isInstallable}
            isInstalled={pwa.isInstalled}
            isIOS={pwa.isIOS}
            onInstall={pwa.install}
            onOpenIOSGuide={() => pwa.setShowIOSGuide(true)}
          />
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? 'Sesi Aç' : 'Sesi Kapat'}
            title={muted ? 'Sesi Aç (M)' : 'Sesi Kapat (M)'}
            className="inline-flex items-center justify-center h-9 px-3 rounded-lg bg-slate-900 border border-slate-800 text-slate-300 hover:text-white hover:border-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {(status === 'PLAYING' || status === 'PAUSED') && (
            <button
              type="button"
              onClick={togglePause}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-slate-900 border border-slate-800 text-xs font-medium text-slate-200 hover:text-white hover:border-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {status === 'PAUSED' ? (
                <>
                  <Play className="w-3.5 h-3.5 text-amber-400" />
                  <span>Devam Et</span>
                </>
              ) : (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span>Duraklat</span>
                </>
              )}
            </button>
          )}
        </div>
      </header>

      {/* Main 3D Arena Frame */}
      <main className="flex-1 w-full flex items-center justify-center py-3">
        <div
          className={`relative w-[min(100%,calc((100vh-168px)*1.6),1040px)] aspect-[16/10] rounded-xl overflow-hidden border border-slate-800 ${THEME_SHELL_BG[themeId]} shadow-2xl`}
        >
          <GameCanvas
            status={status}
            playerMode={playerMode}
            levelIndex={levelIndex}
            resetSignal={resetSignal}
            highScore={highScore}
            themeId={themeId}
            onHudUpdate={handleHudUpdate}
            onLevelComplete={handleLevelComplete}
            onVictory={handleVictory}
            onGameOver={handleGameOver}
          />

          {/* Subtle Launch Prompt when ball rests on paddle during play */}
          {status === 'PLAYING' && hud.ballAttached && (
            <div className="pointer-events-none absolute inset-x-0 bottom-5 flex justify-center">
              <p className="px-4 py-1.5 rounded-md bg-slate-950/90 border border-slate-800 text-xs font-medium text-slate-200">
                {playerMode === '2P'
                  ? 'Fırlat: O1 (Tık / ↑) · O2 (W) · Tümü (Space)'
                  : 'Topu fırlatmak için tıklayın veya Space tuşuna basın'}
              </p>
            </div>
          )}

          {/* TITLE MENU OVERLAY (No backdrop-blur over WebGL) */}
          {status === 'TITLE_MENU' && (
            <div className="absolute inset-0 bg-slate-950/82 flex items-center justify-center p-3 md:p-5 overflow-y-auto">
              <div className="w-full max-w-xl bg-slate-900/95 border border-slate-800 rounded-xl p-4 md:p-5 text-center shadow-2xl">
                <p className="text-xs font-medium text-amber-400 mb-0.5">
                  3D DX-Ball Arcade · 100 Seviye
                </p>
                <h2 className="font-[family-name:var(--font-display)] text-2xl md:text-3xl font-extrabold tracking-tight text-white mb-1.5 text-balance">
                  Tuğla Kıran 3D
                </h2>
                <p className="text-xs md:text-sm text-slate-300 leading-relaxed mb-3">
                  Her tuğla <span className="font-mono font-semibold text-amber-400">+10</span> puan, her seviyede{' '}
                  <span className="font-semibold text-white">3 hak</span>. Bölüm bonusu: 1–10{' '}
                  <span className="font-mono text-emerald-400">+100</span>, 11–20{' '}
                  <span className="font-mono text-emerald-400">+200</span> … 91–100{' '}
                  <span className="font-mono text-emerald-400">+1000</span> puan.
                </p>

                {/* 1P / 2P Mode Selector */}
                <div className="grid grid-cols-2 gap-2 mb-3">
                  <button
                    type="button"
                    onClick={() => handleSelectMode('1P')}
                    className={`flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      playerMode === '1P'
                        ? 'bg-amber-500/15 border-amber-400 text-amber-300'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    <User className="w-4 h-4" />
                    <span>1 Oyuncu (Tek Kişilik)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectMode('2P')}
                    className={`flex items-center justify-center gap-2 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      playerMode === '2P'
                        ? 'bg-cyan-500/15 border-cyan-400 text-cyan-300'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                  >
                    <Users className="w-4 h-4" />
                    <span>2 Oyuncu (Aynı Anda)</span>
                  </button>
                </div>

                {/* Starting Level Selector (1..100) */}
                <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-slate-950/75 border border-slate-800 mb-3 text-xs">
                  <div className="text-left">
                    <span className="font-semibold text-slate-200">Başlangıç Seviyesi</span>
                    <span className="ml-2 font-mono text-emerald-400">
                      +{getLevelBonus(startLevelNumber)} Bölüm Puanı
                    </span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleChangeStartLevel(startLevelNumber - 10)}
                      disabled={startLevelNumber <= 1}
                      className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer font-mono"
                    >
                      -10
                    </button>
                    <button
                      type="button"
                      onClick={() => handleChangeStartLevel(startLevelNumber - 1)}
                      disabled={startLevelNumber <= 1}
                      className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer font-mono"
                    >
                      -1
                    </button>
                    <select
                      aria-label="Başlangıç Seviyesi"
                      value={startLevelNumber}
                      onChange={(e) => handleChangeStartLevel(Number(e.target.value))}
                      className="px-2 py-1 rounded bg-slate-900 border border-slate-700 text-amber-300 font-mono font-bold text-xs focus:outline-none focus:border-amber-400 cursor-pointer"
                    >
                      {LEVELS.map((lvl) => (
                        <option key={lvl.number} value={lvl.number}>
                          Seviye {lvl.number} (+{lvl.levelBonus})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => handleChangeStartLevel(startLevelNumber + 1)}
                      disabled={startLevelNumber >= LEVELS.length}
                      className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer font-mono"
                    >
                      +1
                    </button>
                    <button
                      type="button"
                      onClick={() => handleChangeStartLevel(startLevelNumber + 10)}
                      disabled={startLevelNumber >= LEVELS.length}
                      className="px-2 py-1 rounded bg-slate-900 border border-slate-800 text-slate-300 hover:text-white disabled:opacity-40 cursor-pointer font-mono"
                    >
                      +10
                    </button>
                  </div>
                </div>

                {/* Theme Selector inside Title Menu */}
                <div className="text-left mb-3">
                  <div className="flex items-center justify-between mb-1">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                      <Palette className="w-3.5 h-3.5 text-slate-400" />
                      <span>3D Arena & Tuğla Teması</span>
                    </span>
                    <span className="text-xs text-slate-400">{activeTheme.shortDesc}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {THEME_LIST.map((t) => {
                      const selected = t.id === themeId;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => handleSelectTheme(t.id)}
                          className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                            selected
                              ? 'bg-slate-800 border-amber-400/70 text-white'
                              : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                          }`}
                        >
                          <span
                            className={`w-2.5 h-2.5 rounded-[2px] shrink-0 ${THEME_SWATCH_CLASS[t.id]}`}
                          />
                          <span className="truncate">{t.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Concise Controls & Hazards Guide */}
                <div className="grid grid-cols-2 gap-3 text-left text-xs bg-slate-950/75 border border-slate-800 rounded-lg p-2.5 mb-3">
                  <div>
                    <p className="font-semibold text-slate-200 mb-0.5">Kontroller</p>
                    {playerMode === '2P' ? (
                      <ul className="space-y-0.5 text-slate-400">
                        <li className="text-amber-300/90">O1: Fare veya ← / → · ↑ / Tık</li>
                        <li className="text-cyan-300/90">O2: A / D · W ile Fırlat</li>
                        <li>Space: Tüm topları fırlat</li>
                      </ul>
                    ) : (
                      <ul className="space-y-0.5 text-slate-400">
                        <li>Raket: Fare veya ← / → / A / D</li>
                        <li>Fırlat: Tık veya Space</li>
                        <li>Zırhlı & Patlayıcı tuğlalar</li>
                      </ul>
                    )}
                  </div>
                  <div>
                    <p className="font-semibold text-slate-200 mb-0.5">Kapsüller & Ateş Topları</p>
                    <ul className="space-y-0.5 text-slate-400">
                      <li>Ödül: Geniş · Çoklu · Ateş · Yavaş · +1</li>
                      <li className="text-yellow-300/90">Sarı Ateş Topu: -50 puan</li>
                      <li className="text-rose-300/90">Kırmızı Ateş Topu: -100 puan</li>
                    </ul>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleStartGame}
                  className="inline-flex items-center justify-center gap-2 px-7 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Seviye {startLevelNumber} ile Başla</span>
                </button>
              </div>
            </div>
          )}

          {/* PAUSED OVERLAY */}
          {status === 'PAUSED' && (
            <div className="absolute inset-0 bg-slate-950/82 flex items-center justify-center p-6">
              <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-xl p-6 text-center shadow-2xl">
                <h2 className="font-[family-name:var(--font-display)] text-2xl font-bold text-white mb-1.5">
                  Oyun Duraklatıldı
                </h2>
                <p className="text-sm text-slate-400 mb-4">
                  Seviye {hud.levelNumber} · {hud.levelName}
                </p>

                <div className="grid grid-cols-2 gap-2 mb-3">
                  <button
                    type="button"
                    onClick={() => handleSelectMode('1P')}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      playerMode === '1P'
                        ? 'bg-amber-500/15 border-amber-400 text-amber-300'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <User className="w-3.5 h-3.5" />
                    <span>1 Oyuncu</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectMode('2P')}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                      playerMode === '2P'
                        ? 'bg-cyan-500/15 border-cyan-400 text-cyan-300'
                        : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Users className="w-3.5 h-3.5" />
                    <span>2 Oyuncu</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2 mb-5">
                  {THEME_LIST.map((t) => {
                    const selected = t.id === themeId;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => handleSelectTheme(t.id)}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          selected
                            ? 'bg-slate-800 border-amber-400/70 text-white'
                            : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                        }`}
                      >
                        <span
                          className={`w-2.5 h-2.5 rounded-[2px] shrink-0 ${THEME_SWATCH_CLASS[t.id]}`}
                        />
                        <span className="truncate">{t.name}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={togglePause}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>Devam Et</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleStartGame}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Baştan Başla</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* LEVEL COMPLETE OVERLAY */}
          {status === 'LEVEL_COMPLETE' && (
            <div className="absolute inset-0 bg-slate-950/84 flex items-center justify-center p-6">
              <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-xl p-6 md:p-7 text-center shadow-2xl">
                <p className="text-xs font-medium text-emerald-400 mb-1">
                  Seviye {hud.levelNumber}/{hud.totalLevels} Tamamlandı · +{hud.levelBonus} Bölüm Puanı
                </p>
                <h2 className="font-[family-name:var(--font-display)] text-2xl md:text-3xl font-bold text-white mb-2">
                  Tüm Tuğlalar Kırıldı!
                </h2>
                <p className="text-sm text-slate-300 mb-5">
                  Sıradaki bölüm: <span className="font-semibold text-white">{nextLevelDef.name}</span> ({nextLevelDef.rows} sıra tuğla · +{nextLevelDef.levelBonus} puan) · 3 yeni hak tanımlandı.
                </p>

                <div className="flex items-center justify-center gap-6 py-3 mb-6 border-y border-slate-800 text-sm">
                  {playerMode === '2P' && (
                    <>
                      <div>
                        <span className="block text-xs text-amber-300">1. Oyuncu</span>
                        <span className="font-mono tabular-nums text-lg font-bold text-amber-400">
                          {hud.p1Score}
                        </span>
                      </div>
                      <div className="h-8 w-px bg-slate-800" />
                      <div>
                        <span className="block text-xs text-cyan-300">2. Oyuncu</span>
                        <span className="font-mono tabular-nums text-lg font-bold text-cyan-400">
                          {hud.p2Score}
                        </span>
                      </div>
                      <div className="h-8 w-px bg-slate-800" />
                    </>
                  )}
                  <div>
                    <span className="block text-xs text-slate-400">
                      {playerMode === '2P' ? 'Toplam' : 'Güncel Puan'}
                    </span>
                    <span className="font-mono tabular-nums text-xl font-bold text-white">
                      {hud.score}
                    </span>
                  </div>
                  <div className="h-8 w-px bg-slate-800" />
                  <div>
                    <span className="block text-xs text-slate-400">Yeni Hak</span>
                    <span className="font-mono tabular-nums text-xl font-bold text-rose-400">
                      {LIVES_PER_LEVEL}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleNextLevel}
                  className="inline-flex items-center gap-2 px-6 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>Sonraki Seviyeye Geç</span>
                </button>
              </div>
            </div>
          )}

          {/* VICTORY OVERLAY ("Kazandın!") */}
          {status === 'VICTORY' && (
            <div className="absolute inset-0 bg-slate-950/88 flex items-center justify-center p-6">
              <div className="w-full max-w-md bg-slate-900 border border-amber-500/40 rounded-xl p-7 text-center shadow-2xl">
                <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-amber-500/15 text-amber-400 mb-3">
                  <Trophy className="w-6 h-6" />
                </div>
                <h2 className="font-[family-name:var(--font-display)] text-4xl font-extrabold text-amber-400 mb-2">
                  Kazandın!
                </h2>
                <p className="text-sm text-slate-300 mb-5">
                  100. seviye (+{hud.levelBonus} bonus) dahil tüm tuğlaları başarıyla temizledin.
                  {playerMode === '2P' ? ` (${twoPlayerLeader})` : ''}
                  {isNewRecord ? ' Yeni en yüksek skor!' : ''}
                </p>

                <div className="flex items-center justify-center gap-6 py-3 mb-6 border-y border-slate-800">
                  {playerMode === '2P' && (
                    <>
                      <div>
                        <span className="block text-xs text-amber-300">1. Oyuncu</span>
                        <span className="font-mono tabular-nums text-xl font-bold text-amber-400">
                          {hud.p1Score}
                        </span>
                      </div>
                      <div className="h-8 w-px bg-slate-800" />
                      <div>
                        <span className="block text-xs text-cyan-300">2. Oyuncu</span>
                        <span className="font-mono tabular-nums text-xl font-bold text-cyan-400">
                          {hud.p2Score}
                        </span>
                      </div>
                      <div className="h-8 w-px bg-slate-800" />
                    </>
                  )}
                  <div>
                    <span className="block text-xs text-slate-400">Toplam Puan</span>
                    <span className="font-mono tabular-nums text-2xl font-bold text-white">
                      {hud.score}
                    </span>
                  </div>
                  <div className="h-8 w-px bg-slate-800" />
                  <div>
                    <span className="block text-xs text-slate-400">Rekor</span>
                    <span className="font-mono tabular-nums text-2xl font-bold text-amber-400">
                      {highScore}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleStartGame}
                  className="inline-flex items-center gap-2 px-7 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Tekrar Oyna</span>
                </button>
              </div>
            </div>
          )}

          {/* GAME OVER OVERLAY */}
          {status === 'GAME_OVER' && (
            <div className="absolute inset-0 bg-slate-950/88 flex items-center justify-center p-6">
              <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-xl p-7 text-center shadow-2xl">
                <p className="text-xs font-medium text-rose-400 mb-1">
                  Hakların Tükendi · Seviye {hud.levelNumber}
                </p>
                <h2 className="font-[family-name:var(--font-display)] text-3xl font-extrabold text-white mb-2">
                  Oyun Bitti
                </h2>
                <p className="text-sm text-slate-300 mb-5">
                  {playerMode === '2P' ? `${twoPlayerLeader} ` : ''}
                  {isNewRecord
                    ? 'Yeni bir en yüksek skor kaydettiniz!'
                    : 'Tekrar deneyerek tüm seviyeleri tamamlayabilirsiniz.'}
                </p>

                <div className="flex items-center justify-center gap-6 py-3 mb-6 border-y border-slate-800">
                  {playerMode === '2P' && (
                    <>
                      <div>
                        <span className="block text-xs text-amber-300">1. Oyuncu</span>
                        <span className="font-mono tabular-nums text-xl font-bold text-amber-400">
                          {hud.p1Score}
                        </span>
                      </div>
                      <div className="h-8 w-px bg-slate-800" />
                      <div>
                        <span className="block text-xs text-cyan-300">2. Oyuncu</span>
                        <span className="font-mono tabular-nums text-xl font-bold text-cyan-400">
                          {hud.p2Score}
                        </span>
                      </div>
                      <div className="h-8 w-px bg-slate-800" />
                    </>
                  )}
                  <div>
                    <span className="block text-xs text-slate-400">Puan</span>
                    <span className="font-mono tabular-nums text-2xl font-bold text-white">
                      {hud.score}
                    </span>
                  </div>
                  <div className="h-8 w-px bg-slate-800" />
                  <div>
                    <span className="block text-xs text-slate-400">Rekor</span>
                    <span className="font-mono tabular-nums text-2xl font-bold text-amber-400">
                      {highScore}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleStartGame}
                  className="inline-flex items-center gap-2 px-7 py-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Tekrar Oyna</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </main>

      {/* Bottom Control, Live Theme Switcher & Active Effects Strip */}
      <footer className="w-full max-w-[1040px] flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-slate-400">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          {playerMode === '2P' ? (
            <>
              <span className="text-amber-300/90">O1: Fare / ← →</span>
              <span aria-hidden="true">·</span>
              <span className="text-cyan-300/90">O2: A / D (W Fırlat)</span>
            </>
          ) : (
            <>
              <span>Fare veya ← / →: Raket</span>
              <span aria-hidden="true">·</span>
              <span>Space / Tık: Fırlat</span>
            </>
          )}
          <span aria-hidden="true">·</span>
          <span>P: Duraklat</span>
        </div>

        {/* Live Theme Segmented Control */}
        <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-900/90 border border-slate-800/90">
          {THEME_LIST.map((t) => {
            const selected = t.id === themeId;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => handleSelectTheme(t.id)}
                title={`${t.name}: ${t.shortDesc}`}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  selected
                    ? 'bg-slate-800 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className={`w-2 h-2 rounded-[2px] shrink-0 ${THEME_SWATCH_CLASS[t.id]}`} />
                <span>{t.name}</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-4">
          {activeEffectsList.length > 0 ? (
            <div className="flex items-center gap-3 font-mono tabular-nums">
              {activeEffectsList.map((eff) => (
                <span key={eff.label} className={`${eff.colorClass} font-semibold`}>
                  {eff.label} {eff.seconds}s
                </span>
              ))}
            </div>
          ) : (
            <span className="font-mono tabular-nums text-slate-500">
              Kalan Tuğla: {hud.bricksRemaining}/{hud.totalBricks}
            </span>
          )}
        </div>
      </footer>

      <PWALaunchModals
        isInstalled={pwa.isInstalled}
        isInstallable={pwa.isInstallable}
        isIOS={pwa.isIOS}
        isIOSSafari={pwa.isIOSSafari}
        showIOSGuide={pwa.showIOSGuide}
        showAndroidPrompt={pwa.showAndroidPrompt}
        onInstall={pwa.install}
        onDismissIOSGuide={pwa.dismissIOSGuide}
        onDismissAndroidPrompt={pwa.dismissAndroidPrompt}
      />
      <OfflineIndicator />
    </div>
  );
}

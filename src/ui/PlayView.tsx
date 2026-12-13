import React, { useEffect, useRef, useState } from 'react';
import {
  Coins,
  Hammer,
  HelpCircle,
  KeyRound,
  Lightbulb,
  Pause,
  Play,
  RotateCcw,
  Rocket,
  Undo2,
  Wind,
  X,
} from 'lucide-react';
import balance from '../config/balance.json';
import type { Level } from '../engine';
import type { AudioEngine } from '../game/audio/AudioEngine';
import { ConfettiSystem } from '../game/Confetti';
import { GameController, type DebugPerfStats, type HudSnapshot } from '../game/GameLoop';
import type { ActivePower } from '../game/Input';
import { levelService } from '../game/levelCache';
import { worldForLevel } from '../game/palette';
import { BoardRenderer } from '../game/Renderer';
import { PT_BR } from '../i18n/pt-BR';
import type { PowerKey } from '../meta/chests';
import type { SaveProfile } from '../store/save';
import { isTestMode } from '../store/testlog';
import { TestRecorder, type TestRecorderApi } from './TestRecorder';

interface PlayViewProps {
  levelIndex: number;
  seed: number;
  modeLabel?: string;
  customParams?: import('../engine').Params;
  profile: SaveProfile;
  audio: AudioEngine;
  confetti: ConfettiSystem;
  onConsumePower: (power: PowerKey, coinCost?: number) => boolean;
  onLevelWon: (snap: HudSnapshot) => void;
  onExit: () => void;
}

export const PlayView: React.FC<PlayViewProps> = ({
  levelIndex,
  seed,
  modeLabel,
  customParams,
  profile,
  audio,
  confetti,
  onConsumePower,
  onLevelWon,
  onExit,
}) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLCanvasElement>(null);
  const boardRef = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef<HTMLCanvasElement>(null);

  const rendererRef = useRef<BoardRenderer | null>(null);
  const controllerRef = useRef<GameController | null>(null);
  const testApiRef = useRef<TestRecorderApi | null>(null);

  const [hud, setHud] = useState<HudSnapshot>({
    levelIndex,
    moves: 0,
    par: 5,
    exits: 0,
    nAlive: 1,
    totalBlocks: 1,
    canUndo: false,
    usedPower: false,
    deadEnd: false,
    won: false,
  });
  const [activePower, setActivePower] = useState<ActivePower>('none');
  const [paused, setPaused] = useState(false);
  const [showHelp, setShowHelp] = useState(false);
  const [isLandscape, setIsLandscape] = useState(false);
  const [hintCooldown, setHintCooldown] = useState(0);
  const [loading, setLoading] = useState(true);
  const [debugStats, setDebugStats] = useState<DebugPerfStats & { genMs: number } | null>(null);
  const isDebugMode =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('debug') === '1';
  const genMsRef = useRef(0);

  const onLevelWonRef = useRef(onLevelWon);
  onLevelWonRef.current = onLevelWon;

  const onConsumePowerRef = useRef(onConsumePower);
  onConsumePowerRef.current = onConsumePower;

  // Initialize Canvas + Controller once
  useEffect(() => {
    const container = rootRef.current;
    const bg = bgRef.current;
    const board = boardRef.current;
    const fx = fxRef.current;
    if (!container || !bg || !board || !fx) return;

    const renderer = new BoardRenderer(bg, board, fx);
    renderer.setOptions({
      blockStyle: profile.settings.blockStyle,
      colorblind: profile.settings.colorblind,
      reducedMotion: profile.settings.reducedMotion,
      dominantHand: profile.settings.dominantHand,
    });
    confetti.setStyle(profile.settings.confettiStyle);
    confetti.setReducedMotion(profile.settings.reducedMotion);

    const controller = new GameController(container, renderer, confetti, audio, {
      onHudChange: (snap) => setHud(snap),
      onWin: (snap) => onLevelWonRef.current(snap),
      onPowerConsumed: (power) => {
        if (power !== 'none') {
          onConsumePowerRef.current(power);
          testApiRef.current?.log('power', { power });
        }
        setActivePower('none');
      },
      onDebugStats: isDebugMode
        ? (stats) => {
            setDebugStats({ ...stats, genMs: genMsRef.current });
          }
        : undefined,
    });

    rendererRef.current = renderer;
    controllerRef.current = controller;

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      setIsLandscape(rect.width > rect.height * 1.15);
      renderer.resize(rect.width, rect.height, controller.state, confetti);
    });
    ro.observe(container);

    return () => {
      ro.disconnect();
      controller.destroy();
      rendererRef.current = null;
      controllerRef.current = null;
    };
  }, [audio, confetti]);

  // Keep renderer/confetti options synced with settings
  useEffect(() => {
    rendererRef.current?.setOptions({
      blockStyle: profile.settings.blockStyle,
      colorblind: profile.settings.colorblind,
      reducedMotion: profile.settings.reducedMotion,
      dominantHand: profile.settings.dominantHand,
    });
    confetti.setStyle(profile.settings.confettiStyle);
    confetti.setReducedMotion(profile.settings.reducedMotion);
    const el = rootRef.current;
    if (el && rendererRef.current && controllerRef.current) {
      const r = el.getBoundingClientRect();
      rendererRef.current.resize(r.width, r.height, controllerRef.current.state, confetti);
    }
  }, [profile.settings, confetti]);

  // Load level asynchronously via Web Worker
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setActivePower('none');
    setPaused(false);

    levelService.getLevelWithMeta(levelIndex, seed, customParams).then(({ level: lv, genMs }: { level: Level; genMs: number }) => {
      if (cancelled) return;
      genMsRef.current = genMs;
      setLoading(false);
      const ctrl = controllerRef.current;
      const rend = rendererRef.current;
      const el = rootRef.current;
      if (ctrl && rend && el) {
        ctrl.loadLevel(lv);
        const rect = el.getBoundingClientRect();
        rend.resize(rect.width, rect.height, ctrl.state, confetti);
        const dims = lv as unknown as { w?: number; h?: number };
        const metaFill = (lv.meta as unknown as { fill?: number }).fill;
        testApiRef.current?.onLevelLoaded({
          w: dims.w ?? null,
          h: dims.h ?? null,
          blocks: lv.blocks.length,
          fill: typeof metaFill === 'number' ? metaFill : null,
        });
      }
      if (!customParams) {
        levelService.pregenerateAhead(levelIndex, seed);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [levelIndex, seed, customParams, confetti]);

  // Hint cooldown timer
  useEffect(() => {
    if (hintCooldown <= 0) return;
    const t = window.setInterval(() => {
      setHintCooldown((v) => Math.max(0, v - 1));
    }, 1000);
    return () => window.clearInterval(t);
  }, [hintCooldown]);

  const togglePower = (power: ActivePower, unlockLv: number, stock: number) => {
    audio.unlock();
    if (levelIndex < unlockLv && !customParams) return;
    if (stock <= 0) return;
    const next = activePower === power ? 'none' : power;
    setActivePower(next);
    controllerRef.current?.setActivePower(next);
    audio.playUiClick();
  };

  // Test mode: unlimited hints (no coin cost, no cooldown)
  const unlimitedHints = isTestMode();

  const handleHint = () => {
    audio.unlock();
    if (unlimitedHints) {
      const free = controllerRef.current?.requestHint();
      if (free) testApiRef.current?.log('hint', { paid: false });
      return;
    }
    if (hintCooldown > 0) {
      if (profile.coins >= balance.powers.hint.price) {
        onConsumePower('hint', balance.powers.hint.price);
        controllerRef.current?.requestHint();
        testApiRef.current?.log('hint', { paid: true });
        setHintCooldown(balance.powers.hint.cooldownSec);
      }
      return;
    }
    const res = controllerRef.current?.requestHint();
    if (res) {
      testApiRef.current?.log('hint', { paid: false });
      setHintCooldown(balance.powers.hint.cooldownSec);
    }
  };

  const world = worldForLevel(levelIndex);
  const isBoss = !modeLabel && levelIndex % 10 === 0;
  const isHard = !modeLabel && !isBoss && levelIndex % 5 === 0;

  const powerButtons = (
    <div
      className={
        isLandscape
          ? 'flex flex-col gap-2 w-28'
          : 'grid grid-cols-6 gap-2 w-full max-w-xl mx-auto'
      }
    >
      <PowerButton
        icon={<Undo2 className="w-5 h-5" />}
        label={PT_BR.hud.undo}
        badge="∞"
        disabled={!hud.canUndo || hud.won}
        active={false}
        onClick={() => {
          audio.unlock();
          if (controllerRef.current?.undo()) {
            testApiRef.current?.log('undo');
          }
        }}
      />
      <PowerButton
        icon={<Lightbulb className="w-5 h-5" />}
        label={PT_BR.hud.hint}
        badge={
          unlimitedHints
            ? '∞'
            : hintCooldown > 0
            ? `${hintCooldown}s`
            : levelIndex < balance.powers.hint.unlockLevel && !customParams
            ? `F${balance.powers.hint.unlockLevel}`
            : 'Grátis'
        }
        locked={levelIndex < balance.powers.hint.unlockLevel && !customParams}
        disabled={
          hud.won ||
          (!unlimitedHints && hintCooldown > 0 && profile.coins < balance.powers.hint.price)
        }
        active={false}
        onClick={handleHint}
      />
      <PowerButton
        icon={<Hammer className="w-5 h-5" />}
        label={PT_BR.hud.hammer}
        badge={
          levelIndex < balance.powers.hammer.unlockLevel && !customParams
            ? `F${balance.powers.hammer.unlockLevel}`
            : `${profile.powers.hammer}`
        }
        locked={levelIndex < balance.powers.hammer.unlockLevel && !customParams}
        disabled={hud.won || profile.powers.hammer <= 0}
        active={activePower === 'hammer'}
        onClick={() =>
          togglePower('hammer', balance.powers.hammer.unlockLevel, profile.powers.hammer)
        }
      />
      <PowerButton
        icon={<Wind className="w-5 h-5" />}
        label={PT_BR.hud.vacuum}
        badge={
          levelIndex < balance.powers.vacuum.unlockLevel && !customParams
            ? `F${balance.powers.vacuum.unlockLevel}`
            : `${profile.powers.vacuum}`
        }
        locked={levelIndex < balance.powers.vacuum.unlockLevel && !customParams}
        disabled={hud.won || profile.powers.vacuum <= 0}
        active={activePower === 'vacuum'}
        onClick={() =>
          togglePower('vacuum', balance.powers.vacuum.unlockLevel, profile.powers.vacuum)
        }
      />
      <PowerButton
        icon={<Rocket className="w-5 h-5" />}
        label={PT_BR.hud.rocket}
        badge={
          levelIndex < balance.powers.rocket.unlockLevel && !customParams
            ? `F${balance.powers.rocket.unlockLevel}`
            : `${profile.powers.rocket}`
        }
        locked={levelIndex < balance.powers.rocket.unlockLevel && !customParams}
        disabled={hud.won || profile.powers.rocket <= 0}
        active={activePower === 'rocket'}
        onClick={() =>
          togglePower('rocket', balance.powers.rocket.unlockLevel, profile.powers.rocket)
        }
      />
      <PowerButton
        icon={<KeyRound className="w-5 h-5" />}
        label={PT_BR.hud.masterKey}
        badge={
          levelIndex < balance.powers.masterKey.unlockLevel && !customParams
            ? `F${balance.powers.masterKey.unlockLevel}`
            : `${profile.powers.masterKey}`
        }
        locked={levelIndex < balance.powers.masterKey.unlockLevel && !customParams}
        disabled={hud.won || profile.powers.masterKey <= 0}
        active={activePower === 'masterKey'}
        onClick={() =>
          togglePower('masterKey', balance.powers.masterKey.unlockLevel, profile.powers.masterKey)
        }
      />
    </div>
  );

  return (
    <div ref={rootRef} className="fixed inset-0 overflow-hidden select-none">
      {/* 3-Layer Canvas Stack */}
      <canvas ref={bgRef} className="fixed inset-0 pointer-events-none" />
      <canvas ref={boardRef} className="fixed inset-0 game-surface" />
      <canvas ref={fxRef} className="fixed inset-0 z-20 pointer-events-none" />

      {/* Top HUD */}
      <div
        className="fixed top-0 left-0 right-0 z-10 flex items-center justify-between px-4 pointer-events-none"
        style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}
      >
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            aria-label={PT_BR.hud.pause}
            onClick={() => {
              audio.unlock();
              audio.playUiClick();
              setPaused(true);
            }}
            className="w-11 h-11 rounded-2xl bg-black/35 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-95 transition-transform"
          >
            <Pause className="w-5 h-5" />
          </button>
          <button
            type="button"
            aria-label={PT_BR.hud.help}
            onClick={() => {
              audio.unlock();
              audio.playUiClick();
              setShowHelp(true);
            }}
            className="w-11 h-11 rounded-2xl bg-black/35 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-95 transition-transform"
          >
            <HelpCircle className="w-5 h-5" />
          </button>
        </div>

        <div className="flex flex-col items-center pointer-events-none">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-white/70">
              {modeLabel ?? world.name}
            </span>
            {isBoss && (
              <span className="px-2 py-0.5 rounded-md bg-amber-400 text-[#1b1426] text-[10px] font-black uppercase">
                {PT_BR.hud.boss}
              </span>
            )}
            {isHard && (
              <span className="px-2 py-0.5 rounded-md bg-rose-500 text-white text-[10px] font-black uppercase">
                {PT_BR.hud.hard}
              </span>
            )}
          </div>
          <div className="text-lg font-black text-white leading-tight">
            {modeLabel ? modeLabel : `${PT_BR.hud.level} ${levelIndex}`}
          </div>
          <div className="text-xs font-semibold text-white/70">
            {PT_BR.hud.moves}: <strong className="text-white">{hud.moves}</strong> •{' '}
            {PT_BR.hud.par} {hud.par}
          </div>
        </div>

        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="h-11 px-3 rounded-2xl bg-black/35 backdrop-blur-md border border-white/15 flex items-center gap-1.5 font-extrabold text-amber-300 text-sm">
            <Coins className="w-4 h-4" />
            <span>{profile.coins}</span>
          </div>
          <button
            type="button"
            aria-label="Reiniciar"
            onClick={() => {
              audio.unlock();
              testApiRef.current?.log('restart');
              controllerRef.current?.restart();
            }}
            className="w-11 h-11 rounded-2xl bg-black/35 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-95 transition-transform"
          >
            <RotateCcw className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Active Power Target Prompt */}
      {activePower !== 'none' && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-20 w-[90%] max-w-md rounded-2xl bg-amber-400 text-[#1b1426] px-4 py-2.5 shadow-xl flex items-center justify-between gap-3">
          <span className="text-xs sm:text-sm font-extrabold">
            {PT_BR.powerPrompts[activePower]}
          </span>
          <button
            type="button"
            onClick={() => {
              setActivePower('none');
              controllerRef.current?.setActivePower('none');
            }}
            className="min-h-9 px-3 rounded-xl bg-[#1b1426] text-white text-xs font-bold shrink-0"
          >
            {PT_BR.powerPrompts.cancel}
          </button>
        </div>
      )}

      {/* Dead-end gentle banner */}
      {hud.deadEnd && !hud.won && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-10 w-[90%] max-w-md rounded-2xl bg-rose-950/90 border border-rose-400/50 px-4 py-2.5 text-center shadow-lg">
          <div className="text-xs font-extrabold text-rose-200">{PT_BR.hud.deadEndTitle}</div>
          <div className="text-[11px] text-rose-100/80">{PT_BR.hud.deadEndDesc}</div>
        </div>
      )}

      {/* Powers Dock (Bottom in Portrait, Side in Landscape) */}
      {isLandscape ? (
        <div
          className={`fixed top-1/2 -translate-y-1/2 z-10 ${
            profile.settings.dominantHand === 'right' ? 'right-4' : 'left-4'
          }`}
        >
          {powerButtons}
        </div>
      ) : (
        <div
          className="fixed bottom-0 left-0 right-0 z-10 px-3 pb-3"
          style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}
        >
          {powerButtons}
        </div>
      )}

      {/* ?debug=1 Telemetry Overlay */}
      {isDebugMode && debugStats && (
        <div className="fixed bottom-20 left-3 z-30 rounded-lg bg-black/75 border border-white/15 px-2.5 py-1.5 font-mono text-[11px] text-emerald-300 pointer-events-none">
          FPS: {debugStats.fps} | CPU: {debugStats.frameCpuMs} ms | Partículas: {debugStats.particles} | Ger.: {debugStats.genMs} ms
        </div>
      )}

      {/* Loading Spinner */}
      {loading && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#1b1426]/65 backdrop-blur-xs">
          <div className="rounded-2xl bg-[#241b35] border border-white/15 px-6 py-4 text-sm font-bold text-white/90 shadow-xl">
            Preparando tabuleiro...
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {paused && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-sm p-5">
          <div className="w-full max-w-sm rounded-3xl bg-[#241b35] border border-white/15 p-6 space-y-3 shadow-2xl">
            <h3 className="text-xl font-black text-center text-white mb-2">
              {PT_BR.pause.title}
            </h3>
            <button
              type="button"
              onClick={() => setPaused(false)}
              className="w-full min-h-12 rounded-2xl bg-emerald-400 text-[#1b1426] font-extrabold flex items-center justify-center gap-2"
            >
              <Play className="w-5 h-5" />
              {PT_BR.pause.resume}
            </button>
            <button
              type="button"
              onClick={() => {
                setPaused(false);
                testApiRef.current?.log('restart');
                controllerRef.current?.restart();
              }}
              className="w-full min-h-12 rounded-2xl bg-white/10 text-white font-bold flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-5 h-5" />
              {PT_BR.pause.restart}
            </button>
            <button
              type="button"
              onClick={() => {
                setPaused(false);
                setShowHelp(true);
              }}
              className="w-full min-h-12 rounded-2xl bg-white/10 text-white font-bold flex items-center justify-center gap-2"
            >
              <HelpCircle className="w-5 h-5" />
              {PT_BR.pause.help}
            </button>
            <button
              type="button"
              onClick={onExit}
              className="w-full min-h-12 rounded-2xl bg-rose-500/20 border border-rose-400/40 text-rose-200 font-bold"
            >
              {PT_BR.pause.exit}
            </button>
          </div>
        </div>
      )}

      {/* Help Modal */}
      {showHelp && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/70 backdrop-blur-sm p-5"
          onClick={() => setShowHelp(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-[#241b35] border border-white/15 p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-xl font-black text-white">{PT_BR.help.title}</h3>
              <button
                type="button"
                onClick={() => setShowHelp(false)}
                className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <ul className="space-y-2.5 text-sm text-white/85 mb-5">
              {PT_BR.help.rules.map((r, i) => (
                <li key={i} className="flex items-start gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-amber-400/20 text-amber-300 font-extrabold text-xs flex items-center justify-center shrink-0 mt-0.5">
                    {i + 1}
                  </span>
                  <span>{r}</span>
                </li>
              ))}
            </ul>
            <button
              type="button"
              onClick={() => setShowHelp(false)}
              className="w-full min-h-12 rounded-2xl bg-amber-400 text-[#1b1426] font-extrabold"
            >
              {PT_BR.help.close}
            </button>
          </div>
        </div>
      )}

      {/* Test mode recorder (renders nothing unless enabled in settings) */}
      <TestRecorder
        levelIndex={levelIndex}
        seed={seed}
        mode={modeLabel ?? 'aventura'}
        hud={hud}
        paused={paused}
        controllerRef={controllerRef}
        apiRef={testApiRef}
      />
    </div>
  );
};

interface PowerButtonProps {
  icon: React.ReactNode;
  label: string;
  badge: string;
  locked?: boolean;
  disabled?: boolean;
  active?: boolean;
  onClick: () => void;
}

const PowerButton: React.FC<PowerButtonProps> = ({
  icon,
  label,
  badge,
  locked,
  disabled,
  active,
  onClick,
}) => (
  <button
    type="button"
    disabled={disabled || locked}
    onClick={onClick}
    className={`min-h-14 rounded-2xl px-1.5 py-1.5 flex flex-col items-center justify-center gap-0.5 border transition-all active:scale-95 ${
      active
        ? 'bg-amber-400 text-[#1b1426] border-amber-200 shadow-lg'
        : locked
        ? 'bg-black/30 text-white/30 border-white/5'
        : disabled
        ? 'bg-black/35 text-white/40 border-white/10'
        : 'bg-black/45 backdrop-blur-md text-white border-white/15 hover:bg-white/15'
    }`}
  >
    {icon}
    <span className="text-[10px] font-bold leading-none truncate max-w-full">{label}</span>
    <span
      className={`text-[10px] font-black leading-none ${
        active ? 'text-[#1b1426]' : locked ? 'text-white/30' : 'text-amber-300'
      }`}
    >
      {badge}
    </span>
  </button>
);

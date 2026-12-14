import {
  applyHammerOnBlock,
  applyHammerOnGate,
  applyMasterKey,
  applyMove,
  applyRocketCell,
  applyVacuumColor,
  blockHasReachableGate,
  canExit,
  createSnapshot,
  exitBlockAtBorder,
  initPlayState,
  restoreSnapshot,
  type Level,
  type Move,
  type State,
  type UndoStep,
} from '../engine';
import { consolidatedHint } from '../engine/hint';
import { hashPositions, type HintSuggestion } from '../engine/solver';
import type { AudioEngine } from './audio/AudioEngine';
import type { ConfettiSystem } from './Confetti';
import { BoardInput, type ActivePower } from './Input';
import { BLOCK_COLORS } from './palette';
import type { BoardRenderer } from './Renderer';

export interface HudSnapshot {
  levelIndex: number;
  moves: number;
  par: number;
  exits: number;
  nAlive: number;
  totalBlocks: number;
  canUndo: boolean;
  usedPower: boolean;
  deadEnd: boolean;
  won: boolean;
}

export interface DebugPerfStats {
  fps: number;
  frameCpuMs: number;
  particles: number;
}

export class GameController {
  public state: State | null = null;
  public undoStack: UndoStep[] = [];
  public movesCount = 0;
  public usedPower = false;
  public won = false;
  public activePower: ActivePower = 'none';

  private preDragSnapshot: UndoStep | null = null;
  private preDragMoves: Move[] = [];
  private comboCount = 0;
  private lastExitTime = 0;

  private renderer: BoardRenderer;
  private confetti: ConfettiSystem;
  private audio: AudioEngine;
  private input: BoardInput;
  private rafId = 0;
  private lastTime = 0;
  private slowMoTime = 0;
  private slowFrames = 0;
  private fpsSamples = 0;
  private fpsAccum = 0;
  private cpuAccum = 0;
  private lastDebugEmit = 0;

  private onHudChange: (snap: HudSnapshot) => void;
  private onWin: (snap: HudSnapshot) => void;
  private onPowerConsumed: (power: ActivePower) => void;
  private onDebugStats?: (stats: DebugPerfStats) => void;

  constructor(
    container: HTMLElement,
    renderer: BoardRenderer,
    confetti: ConfettiSystem,
    audio: AudioEngine,
    handlers: {
      onHudChange: (snap: HudSnapshot) => void;
      onWin: (snap: HudSnapshot) => void;
      onPowerConsumed: (power: ActivePower) => void;
      onDebugStats?: (stats: DebugPerfStats) => void;
    }
  ) {
    this.renderer = renderer;
    this.confetti = confetti;
    this.audio = audio;
    this.onHudChange = handlers.onHudChange;
    this.onWin = handlers.onWin;
    this.onPowerConsumed = handlers.onPowerConsumed;
    this.onDebugStats = handlers.onDebugStats;

    this.input = new BoardInput(
      container,
      renderer,
      () => (this.won ? null : this.state),
      () => this.activePower,
      {
        onFirstGesture: () => this.audio.unlock(),
        onBeginDrag: () => {
          if (!this.state) return;
          this.renderer.setHint(null);
          this.preDragSnapshot = createSnapshot(this.state);
          this.preDragMoves = [];
          this.audio.playPickup();
        },
        onLockedTap: () => {
          this.audio.playBump();
        },
        onBump: () => {
          this.audio.playBump();
        },
        onUnitMoves: (moves) => {
          if (!this.state) return;
          for (const m of moves) {
            this.preDragMoves.push(m);
            applyMove(this.state, m.b, m.dx, m.dy);
            this.audio.playSlide();
          }
          this.renderer.markDirty();
        },
        onBorderExit: (b, gi) => {
          this.handleBorderExit(b, gi);
        },
        onEndDrag: (_b, didMove) => {
          if (!this.state) return;
          if (didMove && this.preDragSnapshot) {
            this.preDragSnapshot.moves = this.preDragMoves;
            this.undoStack.push(this.preDragSnapshot);
            this.movesCount++;
            this.emitHud();
          }
          this.preDragSnapshot = null;
          this.preDragMoves = [];
          this.renderer.markDirty();
        },
        onPowerTargetBlock: (b, relX, relY) => {
          this.handlePowerOnBlock(b, relX, relY);
        },
        onPowerTargetGate: (gi) => {
          this.handlePowerOnGate(gi);
        },
      }
    );

    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  public destroy(): void {
    cancelAnimationFrame(this.rafId);
    this.input.destroy();
  }

  public loadLevel(lv: Level): void {
    this.state = initPlayState(lv);
    this.undoStack = [];
    this.movesCount = 0;
    this.usedPower = false;
    this.won = false;
    this.activePower = 'none';
    this.comboCount = 0;
    this.slowMoTime = 0;
    this.slowFrames = 0;
    this.confetti.clear();
    this.confetti.setAdaptiveDensity(1);
    this.renderer.syncState(this.state);
    this.emitHud();
  }

  public setActivePower(power: ActivePower): void {
    this.activePower = power;
  }

  public undo(): boolean {
    if (!this.state || this.won || this.undoStack.length === 0) return false;
    const snap = this.undoStack.pop()!;
    restoreSnapshot(this.state, snap);
    this.movesCount = Math.max(0, this.movesCount - (snap.usedPower ? 0 : 1));
    this.renderer.setHint(null);
    this.renderer.syncVisualPositions(this.state);
    this.renderer.markBgDirty();
    this.renderer.markDirty();
    this.audio.playUndo();
    this.emitHud();
    return true;
  }

  public restart(): void {
    if (!this.state) return;
    this.loadLevel(this.state.lv);
    this.audio.playUndo();
  }

  public requestHint(): HintSuggestion | null {
    if (!this.state || this.won) return null;
    // Positions already passed through in this attempt (the undo stack holds every earlier state):
    // the hint must not send the player back to one of them.
    const avoid = new Set<number>();
    for (const step of this.undoStack) {
      if (step.prevAlive && step.prevX && step.prevY) {
        avoid.add(hashPositions(step.prevAlive, step.prevX, step.prevY));
      }
    }
    const hint = consolidatedHint(this.state, avoid);
    this.renderer.setHint(hint);
    if (hint) {
      this.usedPower = true;
      this.audio.playUiClick();
      this.emitHud();
    }
    return hint;
  }

  private handleBorderExit(b: number, expectedGateIdx: number): void {
    if (!this.state || !this.state.alive[b]) return;
    const s = this.state;
    const bx = s.x[b];
    const by = s.y[b];
    const gi = exitBlockAtBorder(s, b);
    if (gi < 0) return;

    const side = s.lv.gates[gi]?.side ?? s.lv.gates[expectedGateIdx]?.side ?? 0;
    this.renderer.addExitAnim(s, b, side);
    const { boardX, boardY, cell } = this.renderer.metrics;
    const col = BLOCK_COLORS[s.lv.blocks[b].color % BLOCK_COLORS.length].fill;
    this.confetti.spawnExitSparks(
      boardX + (bx + 0.5) * cell,
      boardY + (by + 0.5) * cell,
      col,
      18
    );

    const now = performance.now();
    if (now - this.lastExitTime < 2200) {
      this.comboCount = Math.min(12, this.comboCount + 1);
    } else {
      this.comboCount = 1;
    }
    this.lastExitTime = now;
    this.audio.playExit(this.comboCount);
    if (this.comboCount >= 2) {
      const { boardW } = this.renderer.metrics;
      this.confetti.addFloatingText(
        `Combo x${this.comboCount}!`,
        boardX + boardW * 0.5,
        boardY + 24
      );
    }

    this.renderer.markBgDirty();
    this.renderer.markDirty();
    this.checkWinAndEmit();
  }

  private handlePowerOnBlock(b: number, relX: number, relY: number): void {
    if (!this.state || this.won) return;
    const power = this.activePower;
    if (power === 'none') return;

    const snap = createSnapshot(this.state, [], true);
    let applied = false;

    if (power === 'hammer') {
      const preGate = Math.max(0, canExit(this.state, b));
      const res = applyHammerOnBlock(this.state, b);
      if (res) {
        applied = true;
        this.audio.playHammer();
        if (res.kind === 'destroy') {
          this.animateExitList([b], preGate);
        }
      }
    } else if (power === 'vacuum') {
      const color = this.state.lv.blocks[b].color;
      const removed = applyVacuumColor(this.state, color);
      if (removed.length > 0) {
        applied = true;
        this.audio.playVacuum();
        this.animateExitList(removed, 0);
      }
    } else if (power === 'rocket') {
      const res = applyRocketCell(this.state, b, relX, relY);
      if (res) {
        applied = true;
        this.audio.playRocket();
        const { boardX, boardY, cell } = this.renderer.metrics;
        const sx = boardX + (this.state.x[b] + relX + 0.5) * cell;
        const sy = boardY + (this.state.y[b] + relY + 0.5) * cell;
        const col = BLOCK_COLORS[this.state.lv.blocks[b].color % BLOCK_COLORS.length].fill;
        this.confetti.spawnExitSparks(sx, sy, col, 24);
        if (res.exited.length > 0) this.animateExitList(res.exited, 0);
      }
    } else if (power === 'masterKey') {
      const exited = applyMasterKey(this.state, b);
      if (exited !== null) {
        applied = true;
        this.audio.playMasterKey();
      }
    }

    if (applied) {
      this.usedPower = true;
      this.undoStack.push(snap);
      this.activePower = 'none';
      this.onPowerConsumed(power);
      this.renderer.setHint(null);
      this.renderer.markBgDirty();
      this.renderer.markDirty();
      this.checkWinAndEmit();
    }
  }

  private handlePowerOnGate(gi: number): void {
    if (!this.state || this.won || this.activePower !== 'hammer') return;
    const snap = createSnapshot(this.state, [], true);
    const exited = applyHammerOnGate(this.state, gi);
    if (exited !== null) {
      this.usedPower = true;
      this.undoStack.push(snap);
      this.activePower = 'none';
      this.onPowerConsumed('hammer');
      this.audio.playHammer();
      this.renderer.markBgDirty();
      this.renderer.markDirty();
      this.checkWinAndEmit();
    }
  }

  private animateExitList(blocks: number[], defaultGateIdx: number): void {
    if (!this.state) return;
    const s = this.state;
    const { boardX, boardY, cell } = this.renderer.metrics;
    for (const b of blocks) {
      const side = s.lv.gates[defaultGateIdx]?.side ?? 0;
      this.renderer.addExitAnim(s, b, side);
      const col = BLOCK_COLORS[s.lv.blocks[b].color % BLOCK_COLORS.length].fill;
      this.confetti.spawnExitSparks(
        boardX + (s.x[b] + 0.5) * cell,
        boardY + (s.y[b] + 0.5) * cell,
        col,
        16
      );
    }
  }

  private checkWinAndEmit(): void {
    if (!this.state) return;
    if (this.state.nAlive === 0 && !this.won) {
      this.won = true;
      if (this.preDragSnapshot) {
        this.preDragSnapshot.moves = this.preDragMoves;
        this.undoStack.push(this.preDragSnapshot);
        this.movesCount++;
        this.preDragSnapshot = null;
      }
      this.slowMoTime = 0.25;
      const isBoss = this.state.lv.index % 10 === 0;
      this.confetti.launchVictory(isBoss);
      this.audio.playVictory(isBoss);
      const snap = this.buildHudSnapshot();
      this.onHudChange(snap);
      this.onWin(snap);
      return;
    }
    this.emitHud();
  }

  private buildHudSnapshot(): HudSnapshot {
    const s = this.state!;
    let deadEnd = false;
    for (let b = 0; b < s.alive.length; b++) {
      if (s.alive[b] && !blockHasReachableGate(s, b)) {
        deadEnd = true;
        break;
      }
    }
    return {
      levelIndex: s.lv.index,
      moves: this.movesCount,
      par: s.lv.meta.par ?? Math.max(s.lv.blocks.length, Math.ceil(s.lv.blocks.length * 1.4)),
      exits: s.exits,
      nAlive: s.nAlive,
      totalBlocks: s.lv.blocks.length,
      canUndo: this.undoStack.length > 0,
      usedPower: this.usedPower,
      deadEnd,
      won: this.won,
    };
  }

  private emitHud(): void {
    if (!this.state) return;
    this.onHudChange(this.buildHudSnapshot());
  }

  private loop = (now: number): void => {
    const rawDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    let dt = rawDt;
    if (this.slowMoTime > 0) {
      this.slowMoTime = Math.max(0, this.slowMoTime - rawDt);
      dt = rawDt * 0.35;
    }

    const t0 = performance.now();
    this.input.stepTowardTarget();
    this.renderer.updateAndRender(dt, this.state, this.confetti);
    const frameCpuMs = performance.now() - t0;

    // Adaptive particle density guard (doc 03 §7 & 06 §6): reduce 25% if >12ms for 30 frames
    if (frameCpuMs > 12) {
      this.slowFrames++;
      if (this.slowFrames >= 30) {
        this.confetti.setAdaptiveDensity(0.75);
      }
    } else if (this.slowFrames > 0) {
      this.slowFrames = Math.max(0, this.slowFrames - 1);
    }

    if (this.onDebugStats) {
      this.fpsSamples++;
      this.fpsAccum += rawDt;
      this.cpuAccum += frameCpuMs;
      if (now - this.lastDebugEmit >= 250 && this.fpsSamples > 0) {
        this.lastDebugEmit = now;
        this.onDebugStats({
          fps: Math.round(this.fpsSamples / Math.max(0.001, this.fpsAccum)),
          frameCpuMs: +(this.cpuAccum / this.fpsSamples).toFixed(2),
          particles: this.confetti.getActiveCount(),
        });
        this.fpsSamples = 0;
        this.fpsAccum = 0;
        this.cpuAccum = 0;
      }
    }

    this.rafId = requestAnimationFrame(this.loop);
  };
}

import { canExitAtBorder, canMove, DX, DY, getBlockCells, getBlockIce } from '../engine';
import type { Move, State } from '../engine';
import type { BoardRenderer } from './Renderer';

export type ActivePower = 'none' | 'hammer' | 'vacuum' | 'rocket' | 'masterKey';

export interface InputCallbacks {
  onBeginDrag: (b: number) => void;
  onLockedTap: (b: number) => void;
  onUnitMoves: (moves: Move[]) => void;
  onBorderExit: (b: number, gi: number) => void;
  onEndDrag: (b: number, didMove: boolean) => void;
  onBump: () => void;
  onPowerTargetBlock: (b: number, relX: number, relY: number) => void;
  onPowerTargetGate: (gi: number) => void;
  onFirstGesture: () => void;
}

export class BoardInput {
  private el: HTMLElement;
  private renderer: BoardRenderer;
  private getState: () => State | null;
  private getActivePower: () => ActivePower;
  private cb: InputCallbacks;

  private activePointerId: number | null = null;
  private dragBlock = -1;
  private grabOffsetCells = { x: 0, y: 0 };
  private dragStartPos = { x: 0, y: 0 };
  private dragMoves: Move[] = [];
  private targetGrid = { x: 0, y: 0 };
  private rawDesired = { x: 0, y: 0 };
  private lastBumpAt = 0;
  private longPressTimer: number | null = null;

  constructor(
    el: HTMLElement,
    renderer: BoardRenderer,
    getState: () => State | null,
    getActivePower: () => ActivePower,
    cb: InputCallbacks
  ) {
    this.el = el;
    this.renderer = renderer;
    this.getState = getState;
    this.getActivePower = getActivePower;
    this.cb = cb;

    el.addEventListener('pointerdown', this.onDown);
    el.addEventListener('pointermove', this.onMove);
    el.addEventListener('pointerup', this.onUp);
    el.addEventListener('pointercancel', this.onUp);
    el.addEventListener('dblclick', this.prevent);
    el.addEventListener('gesturestart', this.prevent as EventListener);
    el.addEventListener('gesturechange', this.prevent as EventListener);
  }

  public destroy(): void {
    this.clearLongPress();
    this.el.removeEventListener('pointerdown', this.onDown);
    this.el.removeEventListener('pointermove', this.onMove);
    this.el.removeEventListener('pointerup', this.onUp);
    this.el.removeEventListener('pointercancel', this.onUp);
    this.el.removeEventListener('dblclick', this.prevent);
    this.el.removeEventListener('gesturestart', this.prevent as EventListener);
    this.el.removeEventListener('gesturechange', this.prevent as EventListener);
  }

  private prevent = (e: Event) => {
    e.preventDefault();
  };

  private clearLongPress(): void {
    if (this.longPressTimer !== null) {
      window.clearTimeout(this.longPressTimer);
      this.longPressTimer = null;
    }
  }

  private toBoardCoords(e: PointerEvent): { gx: number; gy: number; fx: number; fy: number } {
    const rect = this.el.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const { boardX, boardY, cell } = this.renderer.metrics;
    const fx = (px - boardX) / cell;
    const fy = (py - boardY) / cell;
    return { gx: Math.floor(fx), gy: Math.floor(fy), fx, fy };
  }

  private hitGate(s: State, e: PointerEvent): number {
    const rect = this.el.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const { boardX, boardY, boardW, boardH, cell, pad } = this.renderer.metrics;
    const thick = Math.max(14, pad + 6);

    for (let gi = 0; gi < s.lv.gates.length; gi++) {
      const g = s.lv.gates[gi];
      let gx = 0;
      let gy = 0;
      let gw = 0;
      let gh = 0;
      if (g.side === 0) {
        gx = boardX + g.start * cell;
        gy = boardY - thick;
        gw = g.len * cell;
        gh = thick + 4;
      } else if (g.side === 2) {
        gx = boardX + g.start * cell;
        gy = boardY + boardH - 4;
        gw = g.len * cell;
        gh = thick + 4;
      } else if (g.side === 3) {
        gx = boardX - thick;
        gy = boardY + g.start * cell;
        gw = thick + 4;
        gh = g.len * cell;
      } else {
        gx = boardX + boardW - 4;
        gy = boardY + g.start * cell;
        gw = thick + 4;
        gh = g.len * cell;
      }
      if (px >= gx && px <= gx + gw && py >= gy && py <= gy + gh) {
        return gi;
      }
    }
    return -1;
  }

  private onDown = (e: PointerEvent): void => {
    this.cb.onFirstGesture();
    // Only the board canvas starts a drag. Taps on modals, HUD buttons and overlays bubble up to this
    // container, and must not pick a piece behind them or capture the pointer (which steals the click).
    if (!(e.target instanceof HTMLCanvasElement)) return;
    if (this.activePointerId !== null) return; // Ignore second finger

    const s = this.getState();
    if (!s) return;

    const power = this.getActivePower();
    const { gx, gy, fx, fy } = this.toBoardCoords(e);

    const gateIdx = this.hitGate(s, e);
    if (gateIdx >= 0) {
      if (power === 'hammer') {
        this.cb.onPowerTargetGate(gateIdx);
        return;
      }
      this.activePointerId = e.pointerId;
      try {
        this.el.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      this.longPressTimer = window.setTimeout(() => {
        this.renderer.setHighlightColor(s.lv.gates[gateIdx].color);
      }, 220);
      return;
    }

    if (gx < 0 || gy < 0 || gx >= s.lv.w || gy >= s.lv.h) return;
    const b = s.occ[gy * s.lv.w + gx];
    if (b < 0 || !s.alive[b]) return;

    if (power !== 'none') {
      const relX = gx - s.x[b];
      const relY = gy - s.y[b];
      this.cb.onPowerTargetBlock(b, relX, relY);
      return;
    }

    if (getBlockIce(s, b) > s.exits) {
      this.renderer.triggerBlockShake(b);
      this.cb.onLockedTap(b);
      return;
    }

    this.activePointerId = e.pointerId;
    try {
      this.el.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    this.dragBlock = b;
    this.grabOffsetCells.x = fx - s.x[b];
    this.grabOffsetCells.y = fy - s.y[b];
    this.dragStartPos.x = s.x[b];
    this.dragStartPos.y = s.y[b];
    this.rawDesired.x = s.x[b];
    this.rawDesired.y = s.y[b];
    this.targetGrid.x = s.x[b];
    this.targetGrid.y = s.y[b];
    this.dragMoves = [];

    this.renderer.setActiveBlock(b);
    this.renderer.setReadyExitGate(canExitAtBorder(s, b));
    this.cb.onBeginDrag(b);
  };

  private onMove = (e: PointerEvent): void => {
    if (e.pointerId !== this.activePointerId || this.dragBlock === -1) return;
    const s = this.getState();
    if (!s || !s.alive[this.dragBlock]) return;

    const { fx, fy } = this.toBoardCoords(e);
    this.rawDesired.x = fx - this.grabOffsetCells.x;
    this.rawDesired.y = fy - this.grabOffsetCells.y;
    this.targetGrid.x = Math.round(this.rawDesired.x);
    this.targetGrid.y = Math.round(this.rawDesired.y);
    this.stepTowardTarget();
  };

  private checkBorderPullExit(s: State, b: number): boolean {
    const gi = canExitAtBorder(s, b);
    if (gi < 0) {
      this.renderer.setReadyExitGate(-1);
      this.renderer.setActiveBlock(b, 0, 0);
      return false;
    }

    const g = s.lv.gates[gi];
    const outDx = DX[g.side];
    const outDy = DY[g.side];
    const pullOut = (this.rawDesired.x - s.x[b]) * outDx + (this.rawDesired.y - s.y[b]) * outDy;
    const perp = Math.abs((this.rawDesired.x - s.x[b]) * outDy + (this.rawDesired.y - s.y[b]) * outDx);

    // Block exits ONLY when flush at the matching open gate AND dragged outward past the border
    if (pullOut >= 0.38 && (pullOut > perp * 0.45 || pullOut >= 0.58)) {
      this.dragBlock = -1;
      this.renderer.setReadyExitGate(-1);
      this.renderer.setActiveBlock(-1);
      this.cb.onBorderExit(b, gi);
      this.cb.onEndDrag(b, true);
      return true;
    }

    // Tactile pull feedback while dragging against an open gate border
    const cell = this.renderer.metrics.cell;
    const clampedPull = Math.max(0, Math.min(0.32, pullOut)) * cell;
    this.renderer.setReadyExitGate(gi);
    this.renderer.setActiveBlock(b, outDx * clampedPull, outDy * clampedPull);
    return false;
  }

  public stepTowardTarget(): void {
    if (this.dragBlock === -1) return;
    const s = this.getState();
    if (!s || !s.alive[this.dragBlock]) {
      this.dragBlock = -1;
      this.renderer.setReadyExitGate(-1);
      this.renderer.setActiveBlock(-1);
      return;
    }

    const b = this.dragBlock;
    for (let k = 0; k < 3; k++) {
      const dx = this.targetGrid.x - s.x[b];
      const dy = this.targetGrid.y - s.y[b];
      if (dx === 0 && dy === 0) break;

      const tryX = dx !== 0 ? Math.sign(dx) : 0;
      const tryY = dy !== 0 ? Math.sign(dy) : 0;
      let stepMove: Move | null = null;

      if (Math.abs(dx) >= Math.abs(dy)) {
        if (tryX !== 0 && canMove(s, b, tryX, 0)) {
          stepMove = { b, dx: tryX, dy: 0 };
        } else if (tryY !== 0 && canMove(s, b, 0, tryY)) {
          stepMove = { b, dx: 0, dy: tryY };
        }
      } else {
        if (tryY !== 0 && canMove(s, b, 0, tryY)) {
          stepMove = { b, dx: 0, dy: tryY };
        } else if (tryX !== 0 && canMove(s, b, tryX, 0)) {
          stepMove = { b, dx: tryX, dy: 0 };
        }
      }

      if (!stepMove) {
        // If blocked at the border in front of a matching gate, test outward border-exit pull
        if (this.checkBorderPullExit(s, b)) return;
        const now = performance.now();
        if (
          canExitAtBorder(s, b) < 0 &&
          now - this.lastBumpAt > 260 &&
          (Math.abs(dx) >= 1 || Math.abs(dy) >= 1)
        ) {
          this.lastBumpAt = now;
          this.cb.onBump();
        }
        return;
      }

      this.cb.onUnitMoves([stepMove]);
      this.dragMoves.push(stepMove);
    }

    if (this.dragBlock === b && s.alive[b]) {
      this.checkBorderPullExit(s, b);
    }
  }

  private onUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.activePointerId) return;
    this.clearLongPress();
    this.renderer.setHighlightColor(-1);
    this.renderer.setReadyExitGate(-1);

    try {
      this.el.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    this.activePointerId = null;
    if (this.dragBlock !== -1) {
      const b = this.dragBlock;
      const s = this.getState();
      const moved =
        !s ||
        !s.alive[b] ||
        s.x[b] !== this.dragStartPos.x ||
        s.y[b] !== this.dragStartPos.y;
      this.dragBlock = -1;
      this.renderer.setActiveBlock(-1);
      this.cb.onEndDrag(b, moved || this.dragMoves.length > 0);
    }
  };
}

export function hitTestBlockCell(s: State, b: number, gx: number, gy: number): boolean {
  for (const [cx, cy] of getBlockCells(s, b)) {
    if (s.x[b] + cx === gx && s.y[b] + cy === gy) return true;
  }
  return false;
}

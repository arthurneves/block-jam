import { DX, DY, getBlockCells, getBlockIce, getGateIce, isBlockWild, type Gate, type State } from '../engine';
import { reachFrom, pathTo, type HintSuggestion } from '../engine/solver';
import type { ConfettiSystem } from './Confetti';
import { BLOCK_COLORS, worldForLevel, type BlockStyleId, type SymbolKind, type WorldDef } from './palette';

export interface LayoutMetrics {
  vw: number;
  vh: number;
  dpr: number;
  isLandscape: boolean;
  cell: number;
  boardX: number;
  boardY: number;
  boardW: number;
  boardH: number;
  pad: number;
}

export interface ExitAnim {
  b: number;
  x: number;
  y: number;
  cells: [number, number][];
  color: number;
  wild: boolean;
  side: number;
  t: number;
  duration: number;
}

export interface BlockVisual {
  rx: number;
  ry: number;
  scale: number;
  shakeT: number;
}

function hasRelCell(cells: [number, number][], tx: number, ty: number): boolean {
  for (let i = 0; i < cells.length; i++) {
    if (cells[i][0] === tx && cells[i][1] === ty) return true;
  }
  return false;
}

export class BoardRenderer {
  private bgCanvas: HTMLCanvasElement;
  private boardCanvas: HTMLCanvasElement;
  private fxCanvas: HTMLCanvasElement;
  private bgCtx: CanvasRenderingContext2D;
  private boardCtx: CanvasRenderingContext2D;
  private fxCtx: CanvasRenderingContext2D;

  // Offscreen sprite atlas caching 10 color/wild textured cell tiles per (style, cell, dpr)
  private atlasCanvas: HTMLCanvasElement | null = null;
  private atlasKey = '';
  private atlasTilePx = 0;

  public metrics: LayoutMetrics = {
    vw: 800,
    vh: 600,
    dpr: 1,
    isLandscape: false,
    cell: 56,
    boardX: 100,
    boardY: 100,
    boardW: 300,
    boardH: 300,
    pad: 16,
  };

  private visuals: BlockVisual[] = [];
  private exitAnims: ExitAnim[] = [];
  private bgDirty = true;
  private boardDirty = true;
  private lastGateIceSig = '';
  private blockStyle: BlockStyleId = 'wood';
  private colorblind = true;
  private reducedMotion = false;
  private dominantHand: 'right' | 'left' = 'right';
  private activeBlock = -1;
  private readyExitGate = -1;
  private highlightColor = -1;
  private hint: HintSuggestion | null = null;
  private hintPulse = 0;
  private tutorialTime = 0;
  private dragPixelOffset = { x: 0, y: 0 };

  constructor(
    bgCanvas: HTMLCanvasElement,
    boardCanvas: HTMLCanvasElement,
    fxCanvas: HTMLCanvasElement
  ) {
    this.bgCanvas = bgCanvas;
    this.boardCanvas = boardCanvas;
    this.fxCanvas = fxCanvas;
    this.bgCtx = bgCanvas.getContext('2d')!;
    this.boardCtx = boardCanvas.getContext('2d')!;
    this.fxCtx = fxCanvas.getContext('2d')!;
  }

  public setOptions(opts: {
    blockStyle: BlockStyleId;
    colorblind: boolean;
    reducedMotion: boolean;
    dominantHand: 'right' | 'left';
  }): void {
    if (
      this.blockStyle !== opts.blockStyle ||
      this.colorblind !== opts.colorblind ||
      this.dominantHand !== opts.dominantHand
    ) {
      this.bgDirty = true;
      this.boardDirty = true;
    }
    this.blockStyle = opts.blockStyle;
    this.colorblind = opts.colorblind;
    this.reducedMotion = opts.reducedMotion;
    this.dominantHand = opts.dominantHand;
  }

  public syncState(s: State): void {
    const n = s.lv.blocks.length;
    this.visuals = Array.from({ length: n }, (_, i) => ({
      rx: s.x[i],
      ry: s.y[i],
      scale: 1,
      shakeT: 0,
    }));
    this.exitAnims.length = 0;
    this.activeBlock = -1;
    this.readyExitGate = -1;
    this.highlightColor = -1;
    this.hint = null;
    this.tutorialTime = 0;
    this.bgDirty = true;
    this.boardDirty = true;
  }

  public syncVisualPositions(s: State): void {
    for (let i = 0; i < s.lv.blocks.length; i++) {
      if (this.visuals[i]) {
        this.visuals[i].rx = s.x[i];
        this.visuals[i].ry = s.y[i];
        this.visuals[i].scale = 1;
        this.visuals[i].shakeT = 0;
      }
    }
    this.activeBlock = -1;
    this.readyExitGate = -1;
    this.dragPixelOffset.x = 0;
    this.dragPixelOffset.y = 0;
    this.boardDirty = true;
  }

  public markDirty(): void {
    this.boardDirty = true;
  }

  public markBgDirty(): void {
    this.bgDirty = true;
  }

  public setActiveBlock(b: number, dragOffsetX = 0, dragOffsetY = 0): void {
    if (
      this.activeBlock !== b ||
      this.dragPixelOffset.x !== dragOffsetX ||
      this.dragPixelOffset.y !== dragOffsetY
    ) {
      this.activeBlock = b;
      this.dragPixelOffset.x = dragOffsetX;
      this.dragPixelOffset.y = dragOffsetY;
      this.boardDirty = true;
    }
  }

  public setReadyExitGate(gi: number): void {
    if (this.readyExitGate !== gi) {
      this.readyExitGate = gi;
      this.boardDirty = true;
    }
  }

  public setHighlightColor(color: number): void {
    this.highlightColor = color;
    this.boardDirty = true;
  }

  public setHint(hint: HintSuggestion | null): void {
    this.hint = hint;
    this.hintPulse = 0;
    this.boardDirty = true;
  }

  public triggerBlockShake(b: number): void {
    if (this.visuals[b] && !this.reducedMotion) {
      this.visuals[b].shakeT = 0.14;
      this.boardDirty = true;
    }
  }

  public addExitAnim(s: State, b: number, side: number): void {
    const cells = getBlockCells(s, b).map(([cx, cy]) => [cx, cy] as [number, number]);
    this.exitAnims.push({
      b,
      x: this.visuals[b]?.rx ?? s.x[b],
      y: this.visuals[b]?.ry ?? s.y[b],
      cells,
      color: s.lv.blocks[b].color,
      wild: isBlockWild(s, b),
      side,
      t: 0,
      duration: 0.22,
    });
    this.boardDirty = true;
  }

  private ensureAtlas(): void {
    const { cell, dpr } = this.metrics;
    const key = `${this.blockStyle}:${cell}:${dpr}`;
    if (key === this.atlasKey && this.atlasCanvas) return;

    this.atlasKey = key;
    const tilePx = Math.max(16, Math.round(cell * dpr));
    this.atlasTilePx = tilePx;

    if (!this.atlasCanvas) {
      this.atlasCanvas = document.createElement('canvas');
    }
    this.atlasCanvas.width = tilePx * 10; // 0..8 colors + index 9 = wild rainbow
    this.atlasCanvas.height = tilePx;
    const actx = this.atlasCanvas.getContext('2d');
    if (!actx) return;

    actx.save();
    actx.scale(dpr, dpr);
    for (let idx = 0; idx < 10; idx++) {
      const ox = idx * cell;
      const col =
        idx === 9
          ? { fill: '#f8fafc', light: '#ffffff', dark: '#94a3b8' }
          : BLOCK_COLORS[idx % BLOCK_COLORS.length];

      if (idx === 9) {
        const wg = actx.createLinearGradient(ox, 0, ox + cell, cell);
        wg.addColorStop(0, '#f43f5e');
        wg.addColorStop(0.35, '#fbbf24');
        wg.addColorStop(0.7, '#34d399');
        wg.addColorStop(1, '#3b82f6');
        actx.fillStyle = wg;
      } else if (this.blockStyle === 'gold') {
        const gg = actx.createLinearGradient(ox, 0, ox, cell);
        gg.addColorStop(0, '#fef08a');
        gg.addColorStop(0.5, col.fill);
        gg.addColorStop(1, col.dark);
        actx.fillStyle = gg;
      } else if (this.blockStyle === 'neon') {
        actx.fillStyle = '#18122b';
      } else {
        actx.fillStyle = col.fill;
      }
      actx.fillRect(ox, 0, cell, cell);

      // Subtle pre-baked texture grain for wood / crystal / pixel / jelly
      if (this.blockStyle === 'wood' && idx !== 9) {
        actx.fillStyle = 'rgba(255,255,255,0.06)';
        actx.fillRect(ox, cell * 0.22, cell, Math.max(1, cell * 0.06));
        actx.fillStyle = 'rgba(0,0,0,0.07)';
        actx.fillRect(ox, cell * 0.68, cell, Math.max(1, cell * 0.06));
      } else if (this.blockStyle === 'crystal' && idx !== 9) {
        actx.fillStyle = 'rgba(255,255,255,0.14)';
        actx.beginPath();
        actx.moveTo(ox, 0);
        actx.lineTo(ox + cell * 0.65, 0);
        actx.lineTo(ox, cell * 0.65);
        actx.closePath();
        actx.fill();
      }
    }
    actx.restore();
  }

  public resize(vw: number, vh: number, s: State | null, confetti: ConfettiSystem): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const isLandscape = vw > vh * 1.15;
    const gridW = s ? s.lv.w : 6;
    const gridH = s ? s.lv.h : 6;

    const safeMargin = 20;
    const hudTop = isLandscape ? 64 : 84;
    const hudBottom = isLandscape ? 24 : 114;
    const hudSide = isLandscape ? 148 : 0;

    const availW = Math.max(220, vw - hudSide - safeMargin * 2);
    const availH = Math.max(220, vh - hudTop - hudBottom - safeMargin);
    const cell = Math.max(36, Math.min(92, Math.floor(Math.min(availW / gridW, availH / gridH))));
    const boardW = cell * gridW;
    const boardH = cell * gridH;

    let boardX = Math.floor((vw - boardW) / 2);
    if (isLandscape) {
      const centerShift = this.dominantHand === 'right' ? -hudSide * 0.42 : hudSide * 0.42;
      boardX = Math.max(
        safeMargin,
        Math.min(vw - boardW - safeMargin, Math.floor((vw - boardW) / 2 + centerShift))
      );
    }
    const boardY = Math.floor(hudTop + (availH - boardH) / 2);

    this.metrics = {
      vw,
      vh,
      dpr,
      isLandscape,
      cell,
      boardX,
      boardY,
      boardW,
      boardH,
      pad: Math.max(12, Math.round(cell * 0.24)),
    };

    for (const c of [this.bgCanvas, this.boardCanvas, this.fxCanvas]) {
      c.width = Math.max(1, Math.floor(vw * dpr));
      c.height = Math.max(1, Math.floor(vh * dpr));
      c.style.width = `${vw}px`;
      c.style.height = `${vh}px`;
    }

    confetti.setViewport(vw, vh);
    this.ensureAtlas();
    this.bgDirty = true;
    this.boardDirty = true;
  }

  public updateAndRender(dt: number, s: State | null, confetti: ConfettiSystem): void {
    confetti.update(dt);

    if (s) {
      let sig = `${s.exits}|`;
      for (let i = 0; i < s.lv.gates.length; i++) {
        sig += `${getGateIce(s, i)},`;
      }
      if (sig !== this.lastGateIceSig) {
        this.lastGateIceSig = sig;
        this.bgDirty = true;
      }

      if (this.hint) {
        this.hintPulse += dt * 4;
        this.boardDirty = true;
      }

      if (this.readyExitGate >= 0) {
        this.boardDirty = true;
      }

      if (s.lv.index <= 2 && s.nAlive > 0 && this.activeBlock === -1) {
        this.tutorialTime += dt;
        this.boardDirty = true;
      }

      if (s.nAlive > 0 && s.nAlive <= 2) {
        this.boardDirty = true;
      }

      const followRate = Math.min(1, dt * 26);
      for (let i = 0; i < s.lv.blocks.length; i++) {
        const v = this.visuals[i];
        if (!v) continue;
        if (s.alive[i]) {
          const dx = s.x[i] - v.rx;
          const dy = s.y[i] - v.ry;
          if (Math.abs(dx) > 0.002 || Math.abs(dy) > 0.002) {
            v.rx += dx * followRate;
            v.ry += dy * followRate;
            this.boardDirty = true;
          } else {
            v.rx = s.x[i];
            v.ry = s.y[i];
          }
          const targetScale = this.activeBlock === i ? 1.04 : 1.0;
          if (Math.abs(targetScale - v.scale) > 0.002) {
            v.scale += (targetScale - v.scale) * followRate;
            this.boardDirty = true;
          } else {
            v.scale = targetScale;
          }
          if (v.shakeT > 0) {
            v.shakeT = Math.max(0, v.shakeT - dt);
            this.boardDirty = true;
          }
        }
      }

      for (let i = this.exitAnims.length - 1; i >= 0; i--) {
        const ea = this.exitAnims[i];
        ea.t += dt;
        this.boardDirty = true;
        if (ea.t >= ea.duration) {
          this.exitAnims.splice(i, 1);
        }
      }
    }

    const { dpr } = this.metrics;
    const world = worldForLevel(s ? s.lv.index : 1);

    if (this.bgDirty) {
      this.bgDirty = false;
      this.ensureAtlas();
      this.bgCtx.save();
      this.bgCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.renderBackground(this.bgCtx, s, world);
      this.bgCtx.restore();
    }

    if (this.boardDirty) {
      this.boardDirty = false;
      this.ensureAtlas();
      this.boardCtx.save();
      this.boardCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (confetti.shakeTime > 0 && !this.reducedMotion) {
        const sx = (Math.random() - 0.5) * confetti.shakeAmp * 2;
        const sy = (Math.random() - 0.5) * confetti.shakeAmp * 2;
        this.boardCtx.translate(sx, sy);
      }
      this.renderBoard(this.boardCtx, s, world);
      this.boardCtx.restore();
    }

    if (confetti.isActive()) {
      this.fxCtx.save();
      this.fxCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      confetti.render(this.fxCtx);
      this.fxCtx.restore();
    } else {
      this.fxCtx.clearRect(0, 0, this.fxCanvas.width, this.fxCanvas.height);
    }
  }

  private renderBackground(ctx: CanvasRenderingContext2D, s: State | null, world: WorldDef): void {
    const { vw, vh, boardX, boardY, boardW, boardH, cell, pad } = this.metrics;

    const grad = ctx.createLinearGradient(0, 0, 0, vh);
    grad.addColorStop(0, world.bgTop);
    grad.addColorStop(1, world.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, vw, vh);

    const rad = ctx.createRadialGradient(
      boardX + boardW * 0.5,
      boardY + boardH * 0.5,
      cell,
      boardX + boardW * 0.5,
      boardY + boardH * 0.5,
      Math.max(boardW, boardH) * 0.85
    );
    rad.addColorStop(0, 'rgba(255,255,255,0.06)');
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rad;
    ctx.fillRect(0, 0, vw, vh);

    if (!s) return;

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 12;
    drawRoundRect(ctx, boardX - pad, boardY - pad, boardW + pad * 2, boardH + pad * 2, 22);
    ctx.fillStyle = world.boardFrame;
    ctx.fill();
    ctx.restore();

    drawRoundRect(ctx, boardX - pad + 1.5, boardY - pad + 1.5, boardW + pad * 2 - 3, boardH + pad * 2 - 3, 21);
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    drawRoundRect(ctx, boardX, boardY, boardW, boardH, 12);
    ctx.fillStyle = world.boardBg;
    ctx.fill();

    ctx.strokeStyle = world.gridLine;
    ctx.lineWidth = 1;
    for (let y = 0; y < s.lv.h; y++) {
      for (let x = 0; x < s.lv.w; x++) {
        const cx = boardX + x * cell;
        const cy = boardY + y * cell;
        if (s.lv.walls[y * s.lv.w + x]) {
          drawRoundRect(ctx, cx + 3, cy + 3, cell - 6, cell - 6, 8);
          ctx.fillStyle = world.wallColor;
          ctx.fill();
          ctx.strokeStyle = 'rgba(0,0,0,0.35)';
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(cx + 10, cy + 10);
          ctx.lineTo(cx + cell - 10, cy + cell - 10);
          ctx.moveTo(cx + cell - 10, cy + 10);
          ctx.lineTo(cx + 10, cy + cell - 10);
          ctx.strokeStyle = 'rgba(0,0,0,0.22)';
          ctx.lineWidth = 2;
          ctx.stroke();
          ctx.lineWidth = 1;
          ctx.strokeStyle = world.gridLine;
        } else {
          ctx.strokeRect(cx + 0.5, cy + 0.5, cell - 1, cell - 1);
        }
      }
    }

    for (let gi = 0; gi < s.lv.gates.length; gi++) {
      this.drawGate(ctx, s, s.lv.gates[gi], gi);
    }
  }

  private drawGate(ctx: CanvasRenderingContext2D, s: State, g: Gate, gi: number): void {
    const { boardX, boardY, boardW, boardH, cell, pad } = this.metrics;
    const col = BLOCK_COLORS[g.color % BLOCK_COLORS.length];
    const iceLeft = Math.max(0, getGateIce(s, gi) - s.exits);
    const thick = Math.max(10, Math.round(pad * 0.85));

    let gx = 0;
    let gy = 0;
    let gw = 0;
    let gh = 0;

    if (g.side === 0) {
      gx = boardX + g.start * cell + 3;
      gy = boardY - thick;
      gw = g.len * cell - 6;
      gh = thick;
    } else if (g.side === 2) {
      gx = boardX + g.start * cell + 3;
      gy = boardY + boardH;
      gw = g.len * cell - 6;
      gh = thick;
    } else if (g.side === 3) {
      gx = boardX - thick;
      gy = boardY + g.start * cell + 3;
      gw = thick;
      gh = g.len * cell - 6;
    } else {
      gx = boardX + boardW;
      gy = boardY + g.start * cell + 3;
      gw = thick;
      gh = g.len * cell - 6;
    }

    ctx.save();
    drawRoundRect(ctx, gx, gy, gw, gh, 6);
    if (iceLeft > 0) {
      ctx.fillStyle = '#93c5fd';
      ctx.fill();
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.fillStyle = col.fill;
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      drawRoundRect(ctx, gx + 2, gy + 2, gw - 4, Math.max(3, gh * 0.35), 4);
      ctx.fill();
    }

    const mx = gx + gw * 0.5;
    const my = gy + gh * 0.5;
    if (iceLeft > 0) {
      ctx.fillStyle = '#0f172a';
      ctx.font = `800 ${Math.max(11, Math.round(thick * 0.72))}px -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`❄${iceLeft}`, mx, my + 0.5);
    } else if (this.colorblind) {
      drawSymbol(ctx, col.symbol, mx, my, Math.min(gw, gh) * 0.34, 'rgba(15,10,26,0.75)');
    }
    ctx.restore();
  }

  private renderBoard(ctx: CanvasRenderingContext2D, s: State | null, world: WorldDef): void {
    const { vw, vh, boardX, boardY, boardW, boardH, cell, pad } = this.metrics;
    ctx.clearRect(0, 0, vw, vh);
    if (!s) return;

    if (s.nAlive > 0 && s.nAlive <= 2) {
      const pulse = 0.25 + 0.15 * Math.sin(performance.now() * 0.006);
      drawRoundRect(ctx, boardX - 3, boardY - 3, boardW + 6, boardH + 6, 14);
      ctx.strokeStyle = `rgba(255, 209, 102, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    // Highlight matching open border gate when dragged block is flush against it
    if (this.readyExitGate >= 0 && s.lv.gates[this.readyExitGate]) {
      const g = s.lv.gates[this.readyExitGate];
      const thick = Math.max(10, Math.round(pad * 0.85));
      const pulse = 0.65 + 0.35 * Math.sin(performance.now() * 0.012);
      let gx = 0;
      let gy = 0;
      let gw = 0;
      let gh = 0;
      if (g.side === 0) {
        gx = boardX + g.start * cell + 2;
        gy = boardY - thick - 2;
        gw = g.len * cell - 4;
        gh = thick + 4;
      } else if (g.side === 2) {
        gx = boardX + g.start * cell + 2;
        gy = boardY + boardH - 2;
        gw = g.len * cell - 4;
        gh = thick + 4;
      } else if (g.side === 3) {
        gx = boardX - thick - 2;
        gy = boardY + g.start * cell + 2;
        gw = thick + 4;
        gh = g.len * cell - 4;
      } else {
        gx = boardX + boardW - 2;
        gy = boardY + g.start * cell + 2;
        gw = thick + 4;
        gh = g.len * cell - 4;
      }
      ctx.save();
      drawRoundRect(ctx, gx, gy, gw, gh, 8);
      ctx.strokeStyle = `rgba(255, 255, 255, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
    }

    for (let pass = 0; pass < 2; pass++) {
      for (let b = 0; b < s.lv.blocks.length; b++) {
        if (!s.alive[b]) continue;
        const isDragged = b === this.activeBlock;
        if ((pass === 0 && isDragged) || (pass === 1 && !isDragged)) continue;

        const v = this.visuals[b] ?? { rx: s.x[b], ry: s.y[b], scale: 1, shakeT: 0 };
        const shakeX =
          v.shakeT > 0 ? Math.sin(v.shakeT * 90) * (cell * 0.09) * (v.shakeT / 0.14) : 0;
        const ox = isDragged ? this.dragPixelOffset.x : 0;
        const oy = isDragged ? this.dragPixelOffset.y : 0;
        const px = boardX + v.rx * cell + shakeX + ox;
        const py = boardY + v.ry * cell + oy;

        const dimmed =
          this.highlightColor !== -1 &&
          s.lv.blocks[b].color !== this.highlightColor &&
          !isBlockWild(s, b);

        this.drawBlock(ctx, s, b, px, py, cell, v.scale, isDragged, dimmed, world);
      }
    }

    for (let i = 0; i < this.exitAnims.length; i++) {
      const ea = this.exitAnims[i];
      const p = Math.min(1, ea.t / ea.duration);
      const ease = p * p;
      const dist = cell * 1.5 * ease;
      const dx = ea.side === 1 ? dist : ea.side === 3 ? -dist : 0;
      const dy = ea.side === 2 ? dist : ea.side === 0 ? -dist : 0;
      const px = boardX + ea.x * cell + dx;
      const py = boardY + ea.y * cell + dy;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p);
      this.drawPolyomino(
        ctx,
        ea.cells,
        px,
        py,
        cell,
        ea.wild ? -1 : ea.color,
        1 - 0.15 * p,
        false,
        '',
        0
      );
      ctx.restore();
    }

    if (this.hint && s.alive[this.hint.b]) {
      const b = this.hint.b;
      const cells = getBlockCells(s, b);
      let sumX = 0;
      let sumY = 0;
      for (let i = 0; i < cells.length; i++) {
        sumX += cells[i][0];
        sumY += cells[i][1];
      }
      const cX = sumX / cells.length + 0.5;
      const cY = sumY / cells.length + 0.5;
      const sx = boardX + (s.x[b] + cX) * cell;
      const sy = boardY + (s.y[b] + cY) * cell;
      const tx = boardX + (this.hint.toX + cX) * cell;
      const ty = boardY + (this.hint.toY + cY) * cell;

      const pulse = 0.65 + 0.35 * Math.sin(this.hintPulse);
      ctx.save();
      ctx.strokeStyle = `rgba(255, 255, 255, ${pulse.toFixed(2)})`;
      ctx.fillStyle = `rgba(255, 209, 102, ${pulse.toFixed(2)})`;
      ctx.lineWidth = Math.max(4, cell * 0.1);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(tx, ty);
      ctx.stroke();

      const ang = Math.atan2(ty - sy, tx - sx);
      const head = Math.max(10, cell * 0.26);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - head * Math.cos(ang - 0.5), ty - head * Math.sin(ang - 0.5));
      ctx.lineTo(tx - head * Math.cos(ang + 0.5), ty - head * Math.sin(ang + 0.5));
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    if (s.lv.index <= 2 && s.nAlive > 0 && this.activeBlock === -1 && !this.hint) {
      this.drawTutorialHand(ctx, s);
    }
  }

  private drawTutorialHand(ctx: CanvasRenderingContext2D, s: State): void {
    let targetB = -1;
    let dest: [number, number] | null = null;
    for (let b = 0; b < s.alive.length; b++) {
      if (!s.alive[b]) continue;
      const r = reachFrom(s, b);
      if (r.exitPos.length > 0) {
        const p = pathTo(r.parent, r.exitPos[0]);
        dest = p[p.length - 1];
        targetB = b;
        break;
      }
    }
    if (targetB === -1 || !dest) return;

    // Find matching open gate so tutorial animates pulling past the border
    const col = s.lv.blocks[targetB].color;
    let outDx = 0;
    let outDy = 0;
    for (const g of s.lv.gates) {
      if (g.color === col) {
        outDx = DX[g.side];
        outDy = DY[g.side];
        break;
      }
    }

    const { boardX, boardY, cell } = this.metrics;
    const cells = getBlockCells(s, targetB);
    let sumX = 0;
    let sumY = 0;
    for (let i = 0; i < cells.length; i++) {
      sumX += cells[i][0];
      sumY += cells[i][1];
    }
    const cX = sumX / cells.length + 0.5;
    const cY = sumY / cells.length + 0.5;

    const sx = boardX + (s.x[targetB] + cX) * cell;
    const sy = boardY + (s.y[targetB] + cY) * cell;
    const tx = boardX + (dest[0] + cX + outDx * 0.8) * cell;
    const ty = boardY + (dest[1] + cY + outDy * 0.8) * cell;

    const cycle = (this.tutorialTime % 2.0) / 2.0;
    const t = cycle < 0.72 ? cycle / 0.72 : 1;
    const ease = 1 - Math.pow(1 - t, 3);
    const hx = sx + (tx - sx) * ease;
    const hy = sy + (ty - sy) * ease;
    const alpha = cycle < 0.14 ? cycle / 0.14 : cycle > 0.85 ? (1 - cycle) / 0.15 : 0.9;

    ctx.save();
    ctx.globalAlpha = Math.max(0, alpha);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 4;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(tx, ty);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = '#ffffff';
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 10;
    ctx.beginPath();
    ctx.arc(hx, hy, Math.max(12, cell * 0.24), 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#1b1426';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.restore();
  }

  private drawBlock(
    ctx: CanvasRenderingContext2D,
    s: State,
    b: number,
    px: number,
    py: number,
    cell: number,
    scale: number,
    elevated: boolean,
    dimmed: boolean,
    _world: WorldDef
  ): void {
    const def = s.lv.blocks[b];
    const cells = getBlockCells(s, b);
    const iceLeft = Math.max(0, getBlockIce(s, b) - s.exits);
    const wild = isBlockWild(s, b);

    ctx.save();
    if (dimmed) ctx.globalAlpha = 0.35;
    this.drawPolyomino(
      ctx,
      cells,
      px,
      py,
      cell,
      wild ? -1 : def.color,
      scale,
      elevated,
      def.arrow,
      iceLeft
    );
    ctx.restore();
  }

  private drawPolyomino(
    ctx: CanvasRenderingContext2D,
    cells: [number, number][],
    px: number,
    py: number,
    cell: number,
    colorId: number,
    scale: number,
    elevated: boolean,
    arrow: '' | 'H' | 'V',
    iceLeft: number
  ): void {
    const pad = Math.max(3, Math.round(cell * 0.07));
    const r = Math.max(8, Math.round(cell * 0.2));

    let minX = 99;
    let minY = 99;
    let maxX = -99;
    let maxY = -99;
    for (let i = 0; i < cells.length; i++) {
      const cx = cells[i][0];
      const cy = cells[i][1];
      if (cx < minX) minX = cx;
      if (cy < minY) minY = cy;
      if (cx > maxX) maxX = cx;
      if (cy > maxY) maxY = cy;
    }
    const centerX = px + (minX + maxX + 1) * 0.5 * cell;
    const centerY = py + (minY + maxY + 1) * 0.5 * cell;

    ctx.save();
    if (scale !== 1) {
      ctx.translate(centerX, centerY);
      ctx.scale(scale, scale);
      ctx.translate(-centerX, -centerY);
    }

    const col =
      colorId === -1
        ? { fill: '#f8fafc', light: '#ffffff', dark: '#94a3b8', symbol: 'star' as SymbolKind }
        : BLOCK_COLORS[colorId % BLOCK_COLORS.length];

    // Drop shadow
    ctx.save();
    ctx.shadowColor = elevated ? 'rgba(0,0,0,0.6)' : 'rgba(0,0,0,0.4)';
    ctx.shadowBlur = elevated ? 18 : 8;
    ctx.shadowOffsetY = elevated ? 10 : 4;
    ctx.fillStyle = col.dark;
    this.fillConnectedCells(ctx, cells, px, py, cell, pad, r);
    ctx.restore();

    // Pre-rendered Sprite Atlas blit clipped to polyomino path
    const atlasIdx = colorId === -1 ? 9 : colorId % 9;
    if (this.atlasCanvas && this.atlasTilePx > 0) {
      ctx.save();
      this.traceConnectedPath(ctx, cells, px, py, cell, pad, r);
      ctx.clip();
      const srcX = atlasIdx * this.atlasTilePx;
      for (let i = 0; i < cells.length; i++) {
        const cx = cells[i][0];
        const cy = cells[i][1];
        ctx.drawImage(
          this.atlasCanvas,
          srcX,
          0,
          this.atlasTilePx,
          this.atlasTilePx,
          px + cx * cell,
          py + cy * cell,
          cell,
          cell
        );
      }
      ctx.restore();
    } else {
      ctx.fillStyle = col.fill;
      this.fillConnectedCells(ctx, cells, px, py, cell, pad, r);
    }

    // Style surface details
    if (this.blockStyle === 'neon') {
      ctx.save();
      ctx.strokeStyle = col.light;
      ctx.lineWidth = 3;
      this.strokeConnectedCells(ctx, cells, px, py, cell, pad, r);
      ctx.restore();
    } else if (this.blockStyle === 'jelly') {
      for (let i = 0; i < cells.length; i++) {
        const bx = px + cells[i][0] * cell + pad + 4;
        const by = py + cells[i][1] * cell + pad + 3;
        drawRoundRect(ctx, bx, by, cell - pad * 2 - 8, Math.max(5, cell * 0.2), 4);
        ctx.fillStyle = 'rgba(255,255,255,0.42)';
        ctx.fill();
      }
    } else if (this.blockStyle === 'crystal') {
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 2;
      this.strokeConnectedCells(ctx, cells, px, py, cell, pad, r);
      ctx.restore();
    } else if (this.blockStyle === 'pixel') {
      for (let i = 0; i < cells.length; i++) {
        const bx = px + cells[i][0] * cell + pad + 3;
        const by = py + cells[i][1] * cell + pad + 3;
        ctx.strokeStyle = 'rgba(0,0,0,0.28)';
        ctx.lineWidth = 2;
        ctx.strokeRect(bx, by, cell - pad * 2 - 6, cell - pad * 2 - 6);
      }
    } else {
      for (let i = 0; i < cells.length; i++) {
        const cx = cells[i][0];
        const cy = cells[i][1];
        if (!hasRelCell(cells, cx, cy - 1)) {
          const bx = px + cx * cell + pad + 3;
          const by = py + cy * cell + pad + 2;
          ctx.fillStyle = 'rgba(255,255,255,0.28)';
          ctx.fillRect(bx, by, cell - pad * 2 - 6, Math.max(3, cell * 0.1));
        }
        if (!hasRelCell(cells, cx, cy + 1)) {
          const bx = px + cx * cell + pad + 3;
          const by = py + (cy + 1) * cell - pad - Math.max(4, cell * 0.11);
          ctx.fillStyle = 'rgba(0,0,0,0.24)';
          ctx.fillRect(bx, by, cell - pad * 2 - 6, Math.max(4, cell * 0.11));
        }
      }
    }

    if (iceLeft > 0) {
      ctx.save();
      ctx.fillStyle = 'rgba(186, 230, 253, 0.55)';
      this.fillConnectedCells(ctx, cells, px, py, cell, pad, r);
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 2.5;
      this.strokeConnectedCells(ctx, cells, px, py, cell, pad, r);
      ctx.restore();
    }

    const badgeCell = cells[0];
    const bcx = px + (badgeCell[0] + 0.5) * cell;
    const bcy = py + (badgeCell[1] + 0.5) * cell;

    if (iceLeft > 0) {
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(bcx, bcy, cell * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#bae6fd';
      ctx.font = `800 ${Math.max(12, Math.round(cell * 0.28))}px -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`❄${iceLeft}`, bcx, bcy + 1);
    } else if (arrow) {
      ctx.fillStyle = 'rgba(15,10,26,0.68)';
      ctx.beginPath();
      ctx.arc(bcx, bcy, cell * 0.24, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = `800 ${Math.max(14, Math.round(cell * 0.32))}px -apple-system, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(arrow === 'H' ? '↔' : '↕', bcx, bcy + 0.5);
    } else if (this.colorblind) {
      drawSymbol(
        ctx,
        col.symbol,
        bcx,
        bcy,
        cell * 0.17,
        this.blockStyle === 'neon' ? col.light : 'rgba(15,10,26,0.52)'
      );
    }

    ctx.restore();
  }

  private traceConnectedPath(
    ctx: CanvasRenderingContext2D,
    cells: [number, number][],
    px: number,
    py: number,
    cell: number,
    pad: number,
    r: number
  ): void {
    ctx.beginPath();
    const radBase = this.blockStyle === 'pixel' ? 3 : r;
    for (let i = 0; i < cells.length; i++) {
      const cx = cells[i][0];
      const cy = cells[i][1];
      const bx = px + cx * cell + pad;
      const by = py + cy * cell + pad;
      const bw = cell - pad * 2;
      const bh = cell - pad * 2;
      const rad = Math.min(radBase, bw * 0.5, bh * 0.5);
      ctx.moveTo(bx + rad, by);
      ctx.lineTo(bx + bw - rad, by);
      ctx.quadraticCurveTo(bx + bw, by, bx + bw, by + rad);
      ctx.lineTo(bx + bw, by + bh - rad);
      ctx.quadraticCurveTo(bx + bw, by + bh, bx + bw - rad, by + bh);
      ctx.lineTo(bx + rad, by + bh);
      ctx.quadraticCurveTo(bx, by + bh, bx, by + bh - rad);
      ctx.lineTo(bx, by + rad);
      ctx.quadraticCurveTo(bx, by, bx + rad, by);
      ctx.closePath();

      if (hasRelCell(cells, cx + 1, cy)) {
        ctx.rect(bx + bw - rad, by, pad * 2 + rad, bh);
      }
      if (hasRelCell(cells, cx, cy + 1)) {
        ctx.rect(bx, by + bh - rad, bw, pad * 2 + rad);
      }
    }
  }

  private fillConnectedCells(
    ctx: CanvasRenderingContext2D,
    cells: [number, number][],
    px: number,
    py: number,
    cell: number,
    pad: number,
    r: number
  ): void {
    const rad = this.blockStyle === 'pixel' ? 3 : r;
    for (let i = 0; i < cells.length; i++) {
      const cx = cells[i][0];
      const cy = cells[i][1];
      const bx = px + cx * cell + pad;
      const by = py + cy * cell + pad;
      const bw = cell - pad * 2;
      const bh = cell - pad * 2;
      drawRoundRect(ctx, bx, by, bw, bh, rad);
      ctx.fill();
      if (hasRelCell(cells, cx + 1, cy)) {
        ctx.fillRect(bx + bw - r, by, pad * 2 + r, bh);
      }
      if (hasRelCell(cells, cx, cy + 1)) {
        ctx.fillRect(bx, by + bh - r, bw, pad * 2 + r);
      }
    }
  }

  private strokeConnectedCells(
    ctx: CanvasRenderingContext2D,
    cells: [number, number][],
    px: number,
    py: number,
    cell: number,
    pad: number,
    r: number
  ): void {
    const rad = this.blockStyle === 'pixel' ? 3 : r;
    for (let i = 0; i < cells.length; i++) {
      const bx = px + cells[i][0] * cell + pad;
      const by = py + cells[i][1] * cell + pad;
      drawRoundRect(ctx, bx, by, cell - pad * 2, cell - pad * 2, rad);
      ctx.stroke();
    }
  }
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawSymbol(
  ctx: CanvasRenderingContext2D,
  kind: SymbolKind,
  cx: number,
  cy: number,
  r: number,
  color: string
): void {
  ctx.save();
  ctx.fillStyle = color;
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1.8, r * 0.25);
  ctx.beginPath();
  switch (kind) {
    case 'circle':
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'square':
      ctx.fillRect(cx - r * 0.85, cy - r * 0.85, r * 1.7, r * 1.7);
      break;
    case 'triangle':
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx + r, cy + r * 0.85);
      ctx.lineTo(cx - r, cy + r * 0.85);
      ctx.closePath();
      ctx.fill();
      break;
    case 'diamond':
      ctx.moveTo(cx, cy - r * 1.05);
      ctx.lineTo(cx + r * 0.9, cy);
      ctx.lineTo(cx, cy + r * 1.05);
      ctx.lineTo(cx - r * 0.9, cy);
      ctx.closePath();
      ctx.fill();
      break;
    case 'star':
      for (let i = 0; i < 10; i++) {
        const rad = i % 2 === 0 ? r * 1.1 : r * 0.48;
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        if (i === 0) ctx.moveTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
        else ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad);
      }
      ctx.closePath();
      ctx.fill();
      break;
    case 'cross':
      ctx.fillRect(cx - r * 0.3, cy - r, r * 0.6, r * 2);
      ctx.fillRect(cx - r, cy - r * 0.3, r * 2, r * 0.6);
      break;
    case 'drop':
      ctx.moveTo(cx, cy - r * 1.05);
      ctx.quadraticCurveTo(cx + r * 1.1, cy + r * 0.3, cx, cy + r);
      ctx.quadraticCurveTo(cx - r * 1.1, cy + r * 0.3, cx, cy - r * 1.05);
      ctx.fill();
      break;
    case 'wave':
      ctx.moveTo(cx - r, cy);
      ctx.quadraticCurveTo(cx - r * 0.4, cy - r, cx, cy);
      ctx.quadraticCurveTo(cx + r * 0.4, cy + r, cx + r, cy);
      ctx.stroke();
      break;
    case 'hex':
      for (let i = 0; i < 6; i++) {
        const a = (i * Math.PI) / 3;
        if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      }
      ctx.closePath();
      ctx.fill();
      break;
  }
  ctx.restore();
}

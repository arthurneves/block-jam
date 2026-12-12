import { CONFETTI_PALETTES, type ConfettiStyleId } from './palette';

export interface FloatingText {
  text: string;
  x: number;
  y: number;
  vy: number;
  life: number;
  ttl: number;
  color: string;
  scale: number;
}

const MAX_PARTICLES = 900;
const FIXED_STEP = 1 / 120;

/** Zero-allocation SoA particle system for fullscreen confetti, fireworks, and exit sparks. */
export class ConfettiSystem {
  private px = new Float32Array(MAX_PARTICLES);
  private py = new Float32Array(MAX_PARTICLES);
  private vx = new Float32Array(MAX_PARTICLES);
  private vy = new Float32Array(MAX_PARTICLES);
  private rot = new Float32Array(MAX_PARTICLES);
  private vrot = new Float32Array(MAX_PARTICLES);
  private flip = new Float32Array(MAX_PARTICLES);
  private vflip = new Float32Array(MAX_PARTICLES);
  private sizeW = new Float32Array(MAX_PARTICLES);
  private sizeH = new Float32Array(MAX_PARTICLES);
  private life = new Float32Array(MAX_PARTICLES);
  private ttl = new Float32Array(MAX_PARTICLES);
  private shape = new Uint8Array(MAX_PARTICLES); // 0 rect, 1 circle, 2 star, 3 ribbon, 4 spark
  private colorIdx = new Uint8Array(MAX_PARTICLES);
  private active = new Uint8Array(MAX_PARTICLES);
  private gravScale = new Float32Array(MAX_PARTICLES);

  private activeCount = 0;
  private cursor = 0;
  private accum = 0;
  private style: ConfettiStyleId = 'classic';
  private palette: string[] = CONFETTI_PALETTES.classic;
  private scheduled: { at: number; fn: () => void }[] = [];
  private elapsed = 0;
  private rainUntil = 0;
  private rainAccum = 0;
  private vw = 800;
  private vh = 600;
  private densityScale = 1;
  private reducedMotion = false;

  public flashAlpha = 0;
  public shakeTime = 0;
  public shakeAmp = 0;
  public texts: FloatingText[] = [];

  public setViewport(w: number, h: number): void {
    this.vw = w;
    this.vh = h;
  }

  public setStyle(style: ConfettiStyleId): void {
    this.style = style;
    this.palette = CONFETTI_PALETTES[style] ?? CONFETTI_PALETTES.classic;
  }

  public setReducedMotion(v: boolean): void {
    this.reducedMotion = v;
  }

  public setAdaptiveDensity(scale: number): void {
    this.densityScale = Math.max(0.4, Math.min(1, scale));
  }

  public getActiveCount(): number {
    return this.activeCount;
  }

  public isActive(): boolean {
    return (
      this.activeCount > 0 ||
      this.scheduled.length > 0 ||
      this.elapsed < this.rainUntil ||
      this.flashAlpha > 0.005 ||
      this.shakeTime > 0 ||
      this.texts.length > 0
    );
  }

  public clear(): void {
    this.active.fill(0);
    this.activeCount = 0;
    this.scheduled.length = 0;
    this.rainUntil = 0;
    this.flashAlpha = 0;
    this.shakeTime = 0;
    this.texts.length = 0;
  }

  private spawnOne(
    x: number,
    y: number,
    vx: number,
    vy: number,
    w: number,
    h: number,
    shape: number,
    colorIndex: number,
    ttl: number,
    grav = 1
  ): void {
    for (let k = 0; k < MAX_PARTICLES; k++) {
      const idx = (this.cursor + k) % MAX_PARTICLES;
      if (!this.active[idx]) {
        this.cursor = (idx + 1) % MAX_PARTICLES;
        this.active[idx] = 1;
        this.activeCount++;
        this.px[idx] = x;
        this.py[idx] = y;
        this.vx[idx] = vx;
        this.vy[idx] = vy;
        this.rot[idx] = Math.random() * Math.PI * 2;
        this.vrot[idx] = (Math.random() - 0.5) * 9;
        this.flip[idx] = Math.random() * Math.PI * 2;
        this.vflip[idx] = (Math.random() - 0.5) * 12;
        this.sizeW[idx] = w;
        this.sizeH[idx] = h;
        this.shape[idx] = shape;
        this.colorIdx[idx] = colorIndex % this.palette.length;
        this.life[idx] = 0;
        this.ttl[idx] = ttl;
        this.gravScale[idx] = grav;
        return;
      }
    }
  }

  public spawnExitSparks(cx: number, cy: number, hexColor: string, count = 18): void {
    const n = this.reducedMotion ? Math.ceil(count * 0.4) : count;
    const prev = this.palette;
    // Temporarily append custom color or match nearest
    let cIdx = prev.indexOf(hexColor);
    if (cIdx === -1) {
      cIdx = Math.floor(Math.random() * prev.length);
    }
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 120 + Math.random() * 280;
      this.spawnOne(
        cx,
        cy,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 60,
        5 + Math.random() * 5,
        5 + Math.random() * 5,
        i % 3 === 0 ? 1 : 4,
        cIdx,
        0.45 + Math.random() * 0.35,
        0.55
      );
    }
  }

  public addFloatingText(text: string, x: number, y: number, color = '#ffd166'): void {
    this.texts.push({
      text,
      x,
      y,
      vy: -54,
      life: 0,
      ttl: 0.95,
      color,
      scale: 1,
    });
  }

  public triggerShake(duration = 0.25, amp = 7): void {
    if (this.reducedMotion) return;
    this.shakeTime = Math.max(this.shakeTime, duration);
    this.shakeAmp = Math.max(this.shakeAmp, amp);
  }

  public launchChestBurst(cx: number, cy: number, isGrand: boolean): void {
    const count = Math.round((isGrand ? 130 : 75) * (this.reducedMotion ? 0.4 : this.densityScale));
    for (let i = 0; i < count; i++) {
      const ang = -Math.PI * 0.5 + (Math.random() - 0.5) * Math.PI * 1.4;
      const spd = 300 + Math.random() * 680;
      const sh = this.style === 'stars' ? 2 : i % 4;
      this.spawnOne(
        cx,
        cy,
        Math.cos(ang) * spd,
        Math.sin(ang) * spd - 120,
        7 + Math.random() * 8,
        5 + Math.random() * 7,
        sh,
        i,
        1.6 + Math.random() * 1.1,
        0.95
      );
    }
  }

  public launchVictory(isBoss: boolean): void {
    this.elapsed = 0;
    this.scheduled.length = 0;

    if (!this.reducedMotion) {
      this.flashAlpha = 0.34;
      this.triggerShake(isBoss ? 0.32 : 0.14, isBoss ? 8 : 4);
    }

    const scale = (this.reducedMotion ? 0.4 : 1) * this.densityScale;
    const sidePerBurst = Math.round((isBoss ? 68 : 48) * scale);
    const topPerWave = Math.round((isBoss ? 90 : 65) * scale);

    const fireSide = () => {
      const y0 = this.vh * 0.58;
      for (let i = 0; i < sidePerBurst; i++) {
        // Left cannon
        const aL = -((55 + Math.random() * 25) * Math.PI) / 180;
        const sL = 750 + Math.random() * 750;
        this.spawnOne(
          -10,
          y0 + (Math.random() - 0.5) * 40,
          Math.cos(aL) * sL,
          Math.sin(aL) * sL,
          7 + Math.random() * 8,
          6 + Math.random() * 8,
          this.pickShape(i),
          i,
          2.6 + Math.random() * 1.2
        );
        // Right cannon
        const aR = Math.PI + ((55 + Math.random() * 25) * Math.PI) / 180;
        const sR = 750 + Math.random() * 750;
        this.spawnOne(
          this.vw + 10,
          y0 + (Math.random() - 0.5) * 40,
          Math.cos(aR) * sR,
          Math.sin(aR) * sR,
          7 + Math.random() * 8,
          6 + Math.random() * 8,
          this.pickShape(i + 1),
          i + 2,
          2.6 + Math.random() * 1.2
        );
      }
    };

    const fireTop = () => {
      for (let i = 0; i < topPerWave; i++) {
        this.spawnOne(
          Math.random() * this.vw,
          -18,
          (Math.random() - 0.5) * 160,
          120 + Math.random() * 280,
          7 + Math.random() * 8,
          6 + Math.random() * 8,
          this.pickShape(i),
          i,
          2.8 + Math.random() * 1.2
        );
      }
    };

    const fireBurst = (cx: number, cy: number) => {
      const n = Math.round(70 * scale);
      for (let i = 0; i < n; i++) {
        const ang = (i / n) * Math.PI * 2 + Math.random() * 0.15;
        const spd = 220 + Math.random() * 440;
        this.spawnOne(
          cx,
          cy,
          Math.cos(ang) * spd,
          Math.sin(ang) * spd,
          5 + Math.random() * 6,
          5 + Math.random() * 6,
          2,
          i,
          1.2 + Math.random() * 0.6,
          0.45
        );
      }
    };

    this.scheduled.push({ at: 0.05, fn: fireSide });
    this.scheduled.push({ at: 0.18, fn: fireSide });
    this.scheduled.push({ at: 0.32, fn: fireSide });
    this.scheduled.push({ at: 0.15, fn: fireTop });
    this.scheduled.push({ at: 0.45, fn: fireTop });
    this.rainUntil = 2.4;

    if (isBoss && !this.reducedMotion) {
      this.scheduled.push({ at: 0.35, fn: () => fireBurst(this.vw * 0.28, this.vh * 0.28) });
      this.scheduled.push({ at: 0.6, fn: () => fireBurst(this.vw * 0.72, this.vh * 0.24) });
      this.scheduled.push({ at: 0.85, fn: () => fireBurst(this.vw * 0.5, this.vh * 0.2) });
    }
  }

  private pickShape(i: number): number {
    if (this.style === 'stars') return 2;
    if (this.style === 'petals') return i % 2 === 0 ? 1 : 3;
    if (this.style === 'shred') return i % 2 === 0 ? 0 : 3;
    return i % 4;
  }

  public update(dt: number): void {
    this.elapsed += dt;

    if (this.flashAlpha > 0) {
      this.flashAlpha = Math.max(0, this.flashAlpha - dt * 1.4);
    }
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
    }

    for (let i = this.scheduled.length - 1; i >= 0; i--) {
      if (this.elapsed >= this.scheduled[i].at) {
        const item = this.scheduled[i];
        this.scheduled.splice(i, 1);
        item.fn();
      }
    }

    if (this.elapsed < this.rainUntil) {
      const rate = (this.reducedMotion ? 22 : 52) * this.densityScale;
      this.rainAccum += dt * rate;
      while (this.rainAccum >= 1) {
        this.rainAccum -= 1;
        this.spawnOne(
          Math.random() * this.vw,
          -14,
          (Math.random() - 0.5) * 90,
          140 + Math.random() * 140,
          7 + Math.random() * 7,
          6 + Math.random() * 7,
          this.pickShape(Math.floor(Math.random() * 10)),
          Math.floor(Math.random() * 16),
          2.6 + Math.random() * 1.0
        );
      }
    }

    for (let i = this.texts.length - 1; i >= 0; i--) {
      const t = this.texts[i];
      t.life += dt;
      t.y += t.vy * dt;
      t.vy *= 0.96;
      if (t.life >= t.ttl) {
        this.texts.splice(i, 1);
      }
    }

    this.accum += dt;
    while (this.accum >= FIXED_STEP) {
      this.accum -= FIXED_STEP;
      this.stepPhysics(FIXED_STEP);
    }
  }

  private stepPhysics(step: number): void {
    if (this.activeCount === 0) return;
    for (let i = 0; i < MAX_PARTICLES; i++) {
      if (!this.active[i]) continue;
      this.life[i] += step;
      if (this.life[i] >= this.ttl[i] || this.py[i] > this.vh + 40) {
        this.active[i] = 0;
        this.activeCount--;
        continue;
      }
      this.vy[i] += 900 * this.gravScale[i] * step;
      this.vx[i] *= 0.985;
      this.vy[i] *= 0.985;
      if (this.vy[i] > 420 && this.gravScale[i] === 1) {
        this.vy[i] = 420;
      }
      this.px[i] += (this.vx[i] + Math.sin(this.life[i] * 7 + i) * 35) * step;
      this.py[i] += this.vy[i] * step;
      this.rot[i] += this.vrot[i] * step;
      this.flip[i] += this.vflip[i] * step;
    }
  }

  public render(ctx: CanvasRenderingContext2D): void {
    ctx.clearRect(0, 0, this.vw, this.vh);

    if (this.flashAlpha > 0.005) {
      ctx.fillStyle = `rgba(255,255,255,${this.flashAlpha.toFixed(3)})`;
      ctx.fillRect(0, 0, this.vw, this.vh);
    }

    if (this.activeCount > 0) {
      for (let c = 0; c < this.palette.length; c++) {
        ctx.fillStyle = this.palette[c];
        for (let i = 0; i < MAX_PARTICLES; i++) {
          if (!this.active[i] || this.colorIdx[i] !== c) continue;
          const rem = 1 - this.life[i] / this.ttl[i];
          const alpha = rem < 0.25 ? Math.max(0, rem / 0.25) : 1;
          ctx.globalAlpha = alpha;

          const x = this.px[i];
          const y = this.py[i];
          const w = this.sizeW[i];
          const h = this.sizeH[i];
          const sh = this.shape[i];
          const flipScale = Math.max(0.2, Math.abs(Math.cos(this.flip[i])));

          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(this.rot[i]);
          ctx.scale(flipScale, 1);

          if (sh === 1 || sh === 4) {
            ctx.beginPath();
            ctx.arc(0, 0, w * 0.45, 0, Math.PI * 2);
            ctx.fill();
          } else if (sh === 2) {
            drawMiniStar(ctx, w * 0.55);
            ctx.fill();
          } else if (sh === 3) {
            ctx.fillRect(-w * 0.7, -h * 0.25, w * 1.4, h * 0.5);
          } else {
            ctx.fillRect(-w * 0.5, -h * 0.5, w, h);
          }
          ctx.restore();
        }
      }
      ctx.globalAlpha = 1;
    }

    if (this.texts.length > 0) {
      ctx.save();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const t of this.texts) {
        const p = t.life / t.ttl;
        const alpha = p < 0.2 ? p / 0.2 : Math.max(0, 1 - (p - 0.2) / 0.8);
        const pop = p < 0.18 ? 0.7 + (p / 0.18) * 0.45 : 1.15 - p * 0.15;
        ctx.globalAlpha = alpha;
        ctx.font = `800 ${Math.round(24 * pop)}px -apple-system, BlinkMacSystemFont, sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(15, 10, 26, 0.85)';
        ctx.strokeText(t.text, t.x, t.y);
        ctx.fillStyle = t.color;
        ctx.fillText(t.text, t.x, t.y);
      }
      ctx.restore();
    }
  }
}

function drawMiniStar(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45;
    const ang = (i * Math.PI) / 5 - Math.PI / 2;
    const px = Math.cos(ang) * rad;
    const py = Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

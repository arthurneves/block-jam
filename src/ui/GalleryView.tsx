import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import { initPlayState, type Gate, type Level, type State } from '../engine';
import type { ConfettiSystem } from '../game/Confetti';
import { WORLDS } from '../game/palette';
import { BoardRenderer } from '../game/Renderer';
import type { SaveProfile } from '../store/save';

interface GalleryViewProps {
  profile: SaveProfile;
  confetti: ConfettiSystem;
  onBack: () => void;
}

const GRID_W = 8;
const GRID_H = 10;

type Cells = [number, number][];

interface GalleryPiece {
  color: number;
  x: number;
  y: number;
  cells: Cells;
  arrow?: '' | 'H' | 'V';
  ice?: number;
}

// Two symmetric wall columns (as in the visual reference), 4 cells up top and 2 lower down.
const WALL_CELLS: Cells = [
  [2, 1],
  [2, 2],
  [2, 3],
  [2, 4],
  [5, 1],
  [5, 2],
  [5, 3],
  [5, 4],
  [2, 7],
  [2, 8],
  [5, 7],
  [5, 8],
];

// Every color (0..8), several shapes, arrows (H and V) and ice counters (15, 5, 5, 3, 3).
const PIECES: GalleryPiece[] = [
  { color: 0, x: 0, y: 0, cells: [[0, 0], [1, 0]] },
  { color: 2, x: 3, y: 0, cells: [[0, 0], [1, 0]] },
  { color: 6, x: 6, y: 0, cells: [[0, 0], [1, 0]] },
  { color: 4, x: 0, y: 1, cells: [[0, 0], [1, 0], [1, 1], [1, 2]] },
  { color: 3, x: 6, y: 1, cells: [[0, 0], [1, 0], [0, 1], [0, 2]] },
  { color: 1, x: 3, y: 2, cells: [[0, 0], [1, 0], [0, 1], [1, 1]], ice: 15 },
  { color: 5, x: 0, y: 4, cells: [[0, 0], [0, 1], [0, 2]] },
  { color: 3, x: 3, y: 4, cells: [[0, 0], [1, 0]], ice: 5 },
  { color: 8, x: 6, y: 4, cells: [[0, 0], [1, 0]], ice: 5 },
  { color: 7, x: 1, y: 5, cells: [[0, 0], [0, 1]] },
  { color: 7, x: 3, y: 5, cells: [[1, 0], [0, 1], [1, 1], [2, 1]] },
  { color: 8, x: 5, y: 5, cells: [[0, 0]] },
  { color: 6, x: 6, y: 5, cells: [[0, 0], [0, 1]], arrow: 'V' },
  { color: 1, x: 7, y: 5, cells: [[0, 0], [0, 1], [0, 2]] },
  { color: 0, x: 0, y: 7, cells: [[0, 0], [1, 0]] },
  { color: 4, x: 3, y: 7, cells: [[0, 0], [1, 0]], arrow: 'H' },
  { color: 2, x: 0, y: 8, cells: [[0, 0], [0, 1], [1, 1]], ice: 3 },
  { color: 5, x: 3, y: 8, cells: [[0, 0], [0, 1], [1, 1]] },
  { color: 3, x: 6, y: 8, cells: [[1, 0], [1, 1], [0, 1]], ice: 3 },
];

// Gates on all four sides (0 = north, 1 = east, 2 = south, 3 = west), one of them frozen.
const GATES: Gate[] = [
  { side: 0, start: 0, len: 2, color: 0, ice: 0 },
  { side: 0, start: 3, len: 2, color: 2, ice: 3 },
  { side: 0, start: 6, len: 2, color: 6, ice: 0 },
  { side: 1, start: 1, len: 3, color: 3, ice: 0 },
  { side: 1, start: 4, len: 2, color: 8, ice: 0 },
  { side: 1, start: 6, len: 3, color: 1, ice: 0 },
  { side: 2, start: 0, len: 2, color: 2, ice: 0 },
  { side: 2, start: 3, len: 2, color: 5, ice: 0 },
  { side: 2, start: 6, len: 2, color: 3, ice: 0 },
  { side: 3, start: 1, len: 3, color: 4, ice: 0 },
  { side: 3, start: 4, len: 3, color: 5, ice: 0 },
  { side: 3, start: 7, len: 2, color: 7, ice: 0 },
];

function buildGalleryLevel(index: number): Level {
  const walls = new Array<boolean>(GRID_W * GRID_H).fill(false);
  for (const [x, y] of WALL_CELLS) walls[y * GRID_W + x] = true;
  return {
    version: 4,
    seed: 0,
    index,
    w: GRID_W,
    h: GRID_H,
    walls,
    gates: GATES.map((g) => ({ ...g })),
    blocks: PIECES.map((p) => ({
      color: p.color,
      cells: p.cells.map(([cx, cy]) => [cx, cy] as [number, number]),
      arrow: p.arrow ?? '',
      ice: p.ice ?? 0,
    })),
    start: PIECES.map((p) => ({ x: p.x, y: p.y })),
    witness: [],
    meta: { colors: 9, scrambleSteps: 0, immediateExits: 0, attempts: 1, fill: 0.5 },
  };
}

/**
 * Debug screen (open the app with ?gallery=1): a fixed test board that shows every color, shape, arrow, ice counter,
 * wall pattern and gate, with a world selector. The stress toggle redraws everything each frame and shows the
 * average frame cost, which is the performance baseline for the visual work.
 */
export const GalleryView: React.FC<GalleryViewProps> = ({ profile, confetti, onBack }) => {
  const rootRef = useRef<HTMLDivElement>(null);
  const bgRef = useRef<HTMLCanvasElement>(null);
  const boardRef = useRef<HTMLCanvasElement>(null);
  const fxRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<BoardRenderer | null>(null);
  const stateRef = useRef<State | null>(null);
  const stressRef = useRef(false);

  const [worldIdx, setWorldIdx] = useState(0);
  const [symbols, setSymbols] = useState(profile.settings.colorblind);
  const [reduced, setReduced] = useState(profile.settings.reducedMotion);
  const [stress, setStress] = useState(false);
  const [stats, setStats] = useState({ fps: 0, ms: 0 });

  useEffect(() => {
    const root = rootRef.current;
    const bg = bgRef.current;
    const board = boardRef.current;
    const fx = fxRef.current;
    if (!root || !bg || !board || !fx) return;

    const renderer = new BoardRenderer(bg, board, fx);
    rendererRef.current = renderer;

    let raf = 0;
    let last = performance.now();
    let frames = 0;
    let cpu = 0;
    let acc = 0;
    const loop = (now: number): void => {
      const rawDt = Math.min(0.05, Math.max(0.001, (now - last) / 1000));
      last = now;
      if (stressRef.current) {
        renderer.markBgDirty();
        renderer.markDirty();
      }
      const t0 = performance.now();
      renderer.updateAndRender(rawDt, stateRef.current, confetti);
      cpu += performance.now() - t0;
      frames++;
      acc += rawDt;
      if (acc >= 0.5) {
        setStats({ fps: Math.round(frames / acc), ms: +(cpu / frames).toFixed(2) });
        frames = 0;
        cpu = 0;
        acc = 0;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) renderer.resize(rect.width, rect.height, stateRef.current, confetti);
    });
    ro.observe(root);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      rendererRef.current = null;
    };
  }, [confetti]);

  useEffect(() => {
    const renderer = rendererRef.current;
    const root = rootRef.current;
    if (!renderer || !root) return;
    renderer.setOptions({
      blockStyle: profile.settings.blockStyle,
      colorblind: symbols,
      reducedMotion: reduced,
      dominantHand: profile.settings.dominantHand,
    });
    const lv = buildGalleryLevel(WORLDS[worldIdx].range[0] + 2);
    const s = initPlayState(lv);
    stateRef.current = s;
    renderer.syncState(s);
    const rect = root.getBoundingClientRect();
    renderer.resize(rect.width, rect.height, s, confetti);
  }, [worldIdx, symbols, reduced, profile.settings.blockStyle, profile.settings.dominantHand, confetti]);

  const toggleStress = (): void => {
    stressRef.current = !stress;
    setStress(!stress);
  };

  const world = WORLDS[worldIdx];

  return (
    <div ref={rootRef} className="fixed inset-0 overflow-hidden select-none">
      <canvas ref={bgRef} className="fixed inset-0 pointer-events-none" />
      <canvas ref={boardRef} className="fixed inset-0 pointer-events-none" />
      <canvas ref={fxRef} className="fixed inset-0 z-20 pointer-events-none" />

      <div
        className="fixed top-0 left-0 right-0 z-10 flex items-center justify-between px-4 pointer-events-none"
        style={{ paddingTop: 'max(12px, env(safe-area-inset-top))' }}
      >
        <button
          type="button"
          aria-label="Voltar"
          onClick={onBack}
          className="w-11 h-11 rounded-2xl bg-black/35 backdrop-blur-md border border-white/15 flex items-center justify-center text-white active:scale-95 transition-transform pointer-events-auto"
        >
          <ArrowLeft className="w-5 h-5" />
        </button>
        <div className="flex flex-col items-center">
          <div className="text-xs font-bold uppercase tracking-wider text-white/70">Galeria (debug)</div>
          <div className="text-lg font-black text-white leading-tight">{world.name}</div>
          <div className="text-[11px] font-mono text-emerald-300">
            FPS {stats.fps} | CPU {stats.ms} ms{stress ? ' | estresse' : ''}
          </div>
        </div>
        <div className="w-11" />
      </div>

      <div
        className="fixed bottom-0 left-0 right-0 z-10 px-3 space-y-2"
        style={{ paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}
      >
        <div className="grid grid-cols-10 gap-1.5 max-w-xl mx-auto">
          {WORLDS.map((w, i) => (
            <button
              key={w.id}
              type="button"
              onClick={() => setWorldIdx(i)}
              className={`min-h-11 rounded-xl text-sm font-extrabold border active:scale-95 ${
                i === worldIdx
                  ? 'bg-amber-400 text-[#1b1426] border-amber-200'
                  : 'bg-black/45 text-white border-white/15'
              }`}
            >
              {w.id}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-3 gap-1.5 max-w-xl mx-auto">
          <GalleryToggle label="Símbolos" on={symbols} onClick={() => setSymbols(!symbols)} />
          <GalleryToggle label="Mov. reduzido" on={reduced} onClick={() => setReduced(!reduced)} />
          <GalleryToggle label="Estresse" on={stress} onClick={toggleStress} />
        </div>
      </div>
    </div>
  );
};

const GalleryToggle: React.FC<{ label: string; on: boolean; onClick: () => void }> = ({
  label,
  on,
  onClick,
}) => (
  <button
    type="button"
    aria-pressed={on}
    onClick={onClick}
    className={`min-h-11 rounded-xl text-xs font-extrabold border active:scale-95 ${
      on ? 'bg-emerald-400 text-[#1b1426] border-emerald-200' : 'bg-black/45 text-white border-white/15'
    }`}
  >
    {label}
  </button>
);

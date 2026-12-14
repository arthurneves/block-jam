import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { GEN_VERSION } from '../engine';
import type { GameController, HudSnapshot } from '../game/GameLoop';
import {
  isTestMode,
  saveSession,
  updateSession,
  type TestBoardInfo,
  type TestEvent,
  type TestEventType,
  type TestSession,
} from '../store/testlog';

export interface TestRecorderApi {
  log: (type: TestEventType, extra?: Partial<TestEvent>) => void;
  onLevelLoaded: (board: TestBoardInfo) => void;
}

interface TestRecorderProps {
  levelIndex: number;
  seed: number;
  mode: string;
  hud: HudSnapshot;
  paused: boolean;
  controllerRef: React.MutableRefObject<GameController | null>;
  apiRef: React.MutableRefObject<TestRecorderApi | null>;
}

export const TestRecorder: React.FC<TestRecorderProps> = ({
  levelIndex,
  seed,
  mode,
  hud,
  paused,
  controllerRef,
  apiRef,
}) => {
  const [enabled] = useState(isTestMode);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [savedMsg, setSavedMsg] = useState(false);

  const startRef = useRef(performance.now());
  const pausedMsRef = useRef(0);
  const pausedAtRef = useRef<number | null>(null);
  const eventsRef = useRef<TestEvent[]>([]);
  const boardRef = useRef<TestBoardInfo | null>(null);
  const hudRef = useRef(hud);
  hudRef.current = hud;
  const prevMovesRef = useRef(0);
  const prevExitsRef = useRef(0);
  const savedRef = useRef(false);
  const idRef = useRef(`${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`);
  const startedAtRef = useRef(new Date().toISOString());

  const activeNow = (): number => {
    const now = performance.now();
    const pausedNow = pausedAtRef.current !== null ? now - pausedAtRef.current : 0;
    return Math.round(now - startRef.current - pausedMsRef.current - pausedNow);
  };

  const log = (type: TestEventType, extra: Partial<TestEvent> = {}): void => {
    if (!enabled) return;
    eventsRef.current.push({ t: activeNow(), type, ...extra });
  };

  apiRef.current = {
    log,
    onLevelLoaded: (board) => {
      boardRef.current = board;
      startRef.current = performance.now();
      pausedMsRef.current = 0;
      pausedAtRef.current = null;
    },
  };

  const flush = (result: 'won' | 'abandoned'): void => {
    if (!enabled || savedRef.current) return;
    const ev = eventsRef.current;
    if (result === 'abandoned' && ev.length === 0) return;
    const count = (t: TestEventType): number => ev.filter((e) => e.type === t).length;
    const firstExit = ev.find((e) => e.type === 'exit');
    const session: TestSession = {
      id: idRef.current,
      startedAt: startedAtRef.current,
      levelIndex,
      seed,
      mode,
      genVersion: GEN_VERSION,
      board: boardRef.current,
      result,
      moves: hudRef.current.moves,
      par: hudRef.current.par,
      undos: count('undo'),
      restarts: count('restart'),
      hints: count('hint'),
      powers: count('power'),
      firstExitMs: firstExit ? firstExit.t : null,
      activeMs: activeNow(),
      totalMs: Math.round(performance.now() - startRef.current),
      events: ev,
      rating: null,
      comment: '',
    };
    saveSession(session);
    savedRef.current = true;
  };

  // Diff HUD snapshots into move / exit events
  useEffect(() => {
    if (!enabled) return;
    const c = controllerRef.current;
    if (hud.exits > prevExitsRef.current) {
      log('exit', { exits: hud.exits });
    }
    prevExitsRef.current = hud.exits;

    if (hud.moves > prevMovesRef.current) {
      const top = c?.undoStack[c.undoStack.length - 1];
      const unit = top?.moves ?? [];
      if (unit.length > 0) {
        const piece = unit[unit.length - 1].b;
        let dx = 0;
        let dy = 0;
        for (const m of unit) {
          dx += m.dx;
          dy += m.dy;
        }
        const color = c?.state?.lv.blocks[piece]?.color;
        log('move', { moveNo: hud.moves, piece, color, dx, dy, steps: unit.length });
      } else {
        log('move', { moveNo: hud.moves });
      }
    }
    prevMovesRef.current = hud.moves;
  }, [hud]);

  // Save the session as soon as the level is won
  useEffect(() => {
    if (enabled && hud.won) flush('won');
  }, [hud.won]);

  useEffect(() => {
    if (!enabled) return;
    if (paused) {
      log('pause');
      pausedAtRef.current = performance.now();
    } else if (pausedAtRef.current !== null) {
      pausedMsRef.current += performance.now() - pausedAtRef.current;
      pausedAtRef.current = null;
      log('resume');
    }
  }, [paused]);

  // Leaving the level without winning stores an abandoned session
  useEffect(
    () => () => {
      if (enabled) flush(hudRef.current.won ? 'won' : 'abandoned');
      apiRef.current = null;
    },
    []
  );

  if (!enabled || !hud.won) return null;

  const persist = (nextRating: number, nextComment: string): void => {
    updateSession(idRef.current, { rating: nextRating > 0 ? nextRating : null, comment: nextComment });
    setSavedMsg(true);
  };

  // Portal to document.body: PlayView is a fixed stacking context, so a z-index inside it cannot beat the victory overlay
  return createPortal(
    <div className="fixed top-3 left-1/2 -translate-x-1/2 z-[200] w-[92%] max-w-md rounded-2xl bg-[#241b35] border border-amber-300/50 p-3 shadow-2xl space-y-2">
      <div className="text-xs font-extrabold text-amber-300">
        Modo de teste: dificuldade da fase {levelIndex}
      </div>
      <div className="flex gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => {
              setRating(n);
              persist(n, comment);
            }}
            className={`flex-1 min-h-10 rounded-xl text-sm font-black ${
              rating === n ? 'bg-amber-400 text-[#1b1426]' : 'bg-white/10 text-white'
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="text-[10px] text-white/60">1 = trivial, 3 = boa, 5 = muito dificil</div>
      <input
        type="text"
        value={comment}
        placeholder="Comentario (opcional)"
        onChange={(e) => setComment(e.target.value)}
        onBlur={() => persist(rating, comment)}
        className="w-full min-h-10 rounded-xl bg-black/40 border border-white/15 px-3 text-sm text-white"
      />
      {savedMsg && <div className="text-[10px] font-bold text-emerald-300">Salvo no log de teste</div>}
    </div>,
    document.body
  );
};

const MODE_KEY = 'block_jam_testmode_v1';
const LOG_KEY = 'block_jam_testlog_v1';
const MAX_SESSIONS = 300;

export type TestEventType =
  | 'move'
  | 'exit'
  | 'undo'
  | 'restart'
  | 'hint'
  | 'power'
  | 'pause'
  | 'resume';

export interface TestEvent {
  /** Active play time in ms since the board was ready (pauses excluded) */
  t: number;
  type: TestEventType;
  moveNo?: number;
  piece?: number;
  color?: number;
  dx?: number;
  dy?: number;
  steps?: number;
  exits?: number;
  power?: string;
  paid?: boolean;
}

export interface TestBoardInfo {
  w: number | null;
  h: number | null;
  blocks: number;
  fill: number | null;
}

export interface TestSession {
  id: string;
  startedAt: string;
  levelIndex: number;
  seed: number;
  mode: string;
  genVersion: number;
  board: TestBoardInfo | null;
  result: 'won' | 'abandoned';
  moves: number;
  par: number;
  undos: number;
  restarts: number;
  hints: number;
  powers: number;
  firstExitMs: number | null;
  activeMs: number;
  totalMs: number;
  events: TestEvent[];
  /** Manual difficulty rating: 1 = trivial, 3 = good, 5 = very hard */
  rating: number | null;
  comment: string;
}

export function isTestMode(): boolean {
  try {
    return localStorage.getItem(MODE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setTestMode(on: boolean): void {
  try {
    if (on) localStorage.setItem(MODE_KEY, '1');
    else localStorage.removeItem(MODE_KEY);
  } catch {
    // ignore
  }
}

export function loadSessions(): TestSession[] {
  try {
    const raw = localStorage.getItem(LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as TestSession[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSessions(list: TestSession[]): void {
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(list));
  } catch {
    // quota: drop the oldest half and retry once
    try {
      localStorage.setItem(LOG_KEY, JSON.stringify(list.slice(Math.floor(list.length / 2))));
    } catch {
      // ignore
    }
  }
}

export function saveSession(session: TestSession): void {
  const list = loadSessions().filter((s) => s.id !== session.id);
  list.push(session);
  writeSessions(list.slice(-MAX_SESSIONS));
}

export function updateSession(id: string, patch: Partial<TestSession>): void {
  const list = loadSessions();
  const idx = list.findIndex((s) => s.id === id);
  if (idx < 0) return;
  list[idx] = { ...list[idx], ...patch };
  writeSessions(list);
}

export function clearSessions(): void {
  try {
    localStorage.removeItem(LOG_KEY);
  } catch {
    // ignore
  }
}

export function exportSessionsJson(): string {
  return JSON.stringify(
    {
      app: 'block-jam-testlog',
      exportedAt: new Date().toISOString(),
      sessions: loadSessions(),
    },
    null,
    1
  );
}

export function downloadSessions(): void {
  const blob = new Blob([exportSessionsJson()], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `block-jam-testlog-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

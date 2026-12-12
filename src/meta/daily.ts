export function localDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function dailySeedForDate(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function dailyLevelIndex(dateKey: string): number {
  const s = dailySeedForDate(dateKey);
  return 15 + (s % 45);
}

export function last30DateKeys(today = new Date()): string[] {
  const out: string[] = [];
  for (let i = 0; i < 30; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    out.push(localDateKey(d));
  }
  return out;
}

export function computeUpdatedStreak(
  prevLastDate: string | null,
  prevStreak: number,
  todayKey: string
): number {
  if (prevLastDate === todayKey) return prevStreak;
  if (!prevLastDate) return 1;
  const prev = new Date(`${prevLastDate}T12:00:00`);
  const curr = new Date(`${todayKey}T12:00:00`);
  const diffDays = Math.round((curr.getTime() - prev.getTime()) / 86400000);
  if (diffDays === 1) return prevStreak + 1;
  return 1;
}

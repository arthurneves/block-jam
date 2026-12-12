import React from 'react';
import { ArrowLeft, Calendar, CheckCircle2, Flame, Play } from 'lucide-react';
import { PT_BR } from '../i18n/pt-BR';
import { dailyLevelIndex, last30DateKeys, localDateKey } from '../meta/daily';
import type { SaveProfile } from '../store/save';

interface DailyViewProps {
  profile: SaveProfile;
  onPlayDate: (dateKey: string) => void;
  onBack: () => void;
}

export const DailyView: React.FC<DailyViewProps> = ({ profile, onPlayDate, onBack }) => {
  const today = localDateKey();
  const keys = last30DateKeys();
  const todayDone = profile.dailyCompleted.includes(today);
  const streakWeek = Math.min(7, profile.dailyStreak % 7 === 0 && profile.dailyStreak > 0 ? 7 : profile.dailyStreak % 7);

  return (
    <div
      className="fixed inset-0 overflow-y-auto bg-gradient-to-b from-[#251a39] via-[#1b1426] to-[#120d1b] text-white"
      style={{
        paddingTop: 'max(16px, env(safe-area-inset-top))',
        paddingBottom: 'max(24px, env(safe-area-inset-bottom))',
      }}
    >
      <div className="max-w-2xl mx-auto px-5 py-3 flex flex-col gap-5">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onBack}
            className="min-h-11 px-3.5 rounded-2xl bg-white/10 border border-white/12 flex items-center gap-2 font-bold text-sm"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar
          </button>
          <h2 className="text-xl font-black">{PT_BR.daily.title}</h2>
          <div className="w-20" />
        </div>

        <p className="text-xs text-white/65 text-center">{PT_BR.daily.subtitle}</p>

        {/* Today Hero Card */}
        <div className="rounded-3xl bg-gradient-to-br from-fuchsia-500/20 to-indigo-500/20 border border-fuchsia-300/35 p-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <Calendar className="w-6 h-6 text-fuchsia-300" />
              <div>
                <div className="text-sm font-black text-white">{PT_BR.daily.todayCard}</div>
                <div className="text-xs text-white/65">
                  {today} • {PT_BR.hud.level} {dailyLevelIndex(today)}
                </div>
              </div>
            </div>
            {todayDone && (
              <span className="px-2.5 py-1 rounded-lg bg-emerald-400/20 border border-emerald-300/40 text-emerald-200 text-xs font-extrabold flex items-center gap-1">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {PT_BR.daily.completedBadge}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={() => onPlayDate(today)}
            className="w-full min-h-13 rounded-2xl bg-fuchsia-400 text-[#1b1426] font-black text-base flex items-center justify-center gap-2 active:scale-95 transition-transform shadow-lg"
          >
            <Play className="w-5 h-5 fill-current" />
            {todayDone ? PT_BR.daily.replayToday : PT_BR.daily.playToday}
          </button>
        </div>

        {/* 7-day Streak Card */}
        <div className="rounded-2xl bg-white/6 border border-white/10 p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-extrabold text-sm">
              <Flame className="w-5 h-5 text-amber-400" />
              <span>
                {PT_BR.daily.streakTitle}: {profile.dailyStreak} {PT_BR.home.days}
              </span>
            </div>
            <span className="text-xs font-bold text-amber-300">{streakWeek}/7</span>
          </div>
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: 7 }, (_, i) => {
              const lit = i < streakWeek;
              return (
                <div
                  key={i}
                  className={`h-2.5 rounded-md ${
                    lit ? 'bg-amber-400' : 'bg-white/12'
                  }`}
                />
              );
            })}
          </div>
          <div className="text-[11px] text-white/60">{PT_BR.daily.streakTarget}</div>
        </div>

        {/* 30-day Archive Grid */}
        <div className="space-y-3">
          <h3 className="text-sm font-black uppercase tracking-wider text-white/75">
            {PT_BR.daily.archiveTitle}
          </h3>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
            {keys.map((dateKey) => {
              const done = profile.dailyCompleted.includes(dateKey);
              const isToday = dateKey === today;
              const shortLabel = dateKey.slice(5); // MM-DD
              return (
                <button
                  key={dateKey}
                  type="button"
                  onClick={() => onPlayDate(dateKey)}
                  className={`min-h-14 rounded-2xl border p-2.5 flex flex-col items-start justify-between text-left active:scale-95 transition-transform ${
                    done
                      ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-100'
                      : isToday
                      ? 'bg-fuchsia-500/20 border-fuchsia-300/55 text-white'
                      : 'bg-white/6 border-white/12 text-white/85 hover:bg-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between w-full">
                    <span className="text-xs font-black">{shortLabel}</span>
                    {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />}
                  </div>
                  <span className="text-[10px] text-white/60">
                    F{dailyLevelIndex(dateKey)}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};

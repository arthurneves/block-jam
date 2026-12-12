import React from 'react';
import { ArrowLeft, Lock, Star } from 'lucide-react';
import { WORLDS } from '../game/palette';
import { PT_BR } from '../i18n/pt-BR';
import type { SaveProfile } from '../store/save';

interface WorldsViewProps {
  profile: SaveProfile;
  onSelectLevel: (levelIndex: number) => void;
  onUnlockWorldCoins: (worldId: number, cost: number) => void;
  onBack: () => void;
}

export const WorldsView: React.FC<WorldsViewProps> = ({
  profile,
  onSelectLevel,
  onUnlockWorldCoins,
  onBack,
}) => {
  const worldStars = (start: number, end: number) => {
    let s = 0;
    for (let i = start; i <= end; i++) s += profile.progress[i]?.stars ?? 0;
    return s;
  };

  return (
    <div
      className="fixed inset-0 overflow-y-auto bg-[#1b1426] text-white"
      style={{
        paddingTop: 'max(16px, env(safe-area-inset-top))',
        paddingBottom: 'max(24px, env(safe-area-inset-bottom))',
      }}
    >
      <div className="max-w-3xl mx-auto px-4 py-3 space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="w-11 h-11 rounded-2xl bg-white/10 flex items-center justify-center active:scale-95"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-2xl font-black">{PT_BR.worlds.title}</h1>
        </div>

        <div className="space-y-4">
          {WORLDS.map((w, idx) => {
            const prev = idx > 0 ? WORLDS[idx - 1] : null;
            const prevStars = prev ? worldStars(prev.range[0], prev.range[1]) : 999;
            const unlocked =
              w.id === 1 ||
              profile.unlockedWorlds.includes(w.id) ||
              prevStars >= 30 ||
              profile.highestLevel >= w.range[0];
            const earned = worldStars(w.range[0], w.range[1]);
            const unlockCost = w.id * 120;

            return (
              <div
                key={w.id}
                className="rounded-3xl border border-white/12 p-4 space-y-3"
                style={{
                  background: `linear-gradient(135deg, ${w.bgTop}, ${w.bgBottom})`,
                }}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-bold uppercase tracking-wider opacity-75">
                      Mundo {w.id} • Fases {w.range[0]}–{w.range[1]}
                    </div>
                    <div className="text-xl font-black">{w.name}</div>
                    <div className="text-xs opacity-75">
                      {PT_BR.worlds.featured}: {w.featured}
                    </div>
                  </div>

                  {unlocked ? (
                    <div className="flex items-center gap-1.5 rounded-2xl bg-black/30 px-3 py-2 font-extrabold text-amber-300 text-sm">
                      <Star className="w-4 h-4 fill-current" />
                      <span>{earned} / 75</span>
                    </div>
                  ) : (
                    <button
                      type="button"
                      disabled={profile.coins < unlockCost}
                      onClick={() => onUnlockWorldCoins(w.id, unlockCost)}
                      className="min-h-11 px-3.5 rounded-2xl bg-amber-400 disabled:bg-white/15 disabled:text-white/40 text-[#1b1426] font-extrabold text-xs flex items-center gap-1.5"
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>
                        {PT_BR.worlds.unlockWithCoins} {unlockCost}
                      </span>
                    </button>
                  )}
                </div>

                {unlocked ? (
                  <div className="grid grid-cols-5 sm:grid-cols-9 gap-2">
                    {Array.from({ length: 25 }, (_, k) => w.range[0] + k).map((lvIdx) => {
                      const rec = profile.progress[lvIdx];
                      const playable = lvIdx <= profile.highestLevel || lvIdx === w.range[0];
                      const isBoss = lvIdx % 10 === 0;
                      const isHard = !isBoss && lvIdx % 5 === 0;
                      return (
                        <button
                          key={lvIdx}
                          type="button"
                          disabled={!playable}
                          onClick={() => onSelectLevel(lvIdx)}
                          className={`min-h-12 rounded-xl flex flex-col items-center justify-center border text-xs font-extrabold transition-transform active:scale-95 ${
                            rec
                              ? 'bg-emerald-500/20 border-emerald-400/50 text-white'
                              : playable
                              ? 'bg-white/15 border-white/30 text-white'
                              : 'bg-black/25 border-white/5 text-white/30'
                          }`}
                        >
                          <span className={isBoss ? 'text-amber-300' : isHard ? 'text-rose-300' : ''}>
                            {lvIdx}
                          </span>
                          <span className="text-[10px] text-amber-300 leading-none mt-0.5">
                            {rec ? '★'.repeat(rec.stars) : playable ? '•' : ''}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="text-xs text-white/65">
                    Conquiste 30 {PT_BR.worlds.starsRequired} no Mundo {w.id - 1} ({prevStars}/30).
                  </div>
                )}
              </div>
            );
          })}

          {profile.highestLevel > 250 && (
            <button
              type="button"
              onClick={() => onSelectLevel(profile.highestLevel)}
              className="w-full min-h-16 rounded-3xl bg-gradient-to-r from-indigo-600 to-purple-700 font-black text-lg"
            >
              {PT_BR.worlds.infinite} — Fase {profile.highestLevel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

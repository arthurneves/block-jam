import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { AudioEngine } from '../game/audio/AudioEngine';
import type { ConfettiSystem } from '../game/Confetti';
import { PT_BR } from '../i18n/pt-BR';
import type { ChestRollResult, ChestTier } from '../meta/chests';

interface ChestModalProps {
  tier: ChestTier;
  result: ChestRollResult;
  confetti: ConfettiSystem;
  audio: AudioEngine;
  onClose: () => void;
}

const TIER_VISUAL: Record<ChestTier, { title: string; gradient: string; glow: string }> = {
  wood: {
    title: PT_BR.chests.wood,
    gradient: 'from-amber-700 to-amber-900 border-amber-400/50',
    glow: 'shadow-amber-500/25',
  },
  silver: {
    title: PT_BR.chests.silver,
    gradient: 'from-slate-300 to-slate-600 border-slate-200/70',
    glow: 'shadow-sky-300/30',
  },
  gold: {
    title: PT_BR.chests.gold,
    gradient: 'from-yellow-400 to-amber-600 border-yellow-200/80',
    glow: 'shadow-yellow-400/40',
  },
  daily: {
    title: PT_BR.chests.daily,
    gradient: 'from-violet-500 to-fuchsia-700 border-fuchsia-300/70',
    glow: 'shadow-fuchsia-400/35',
  },
};

const RARITY_BADGE: Record<string, string> = {
  common: 'bg-slate-700/80 text-slate-200',
  rare: 'bg-sky-500/30 text-sky-200 border border-sky-400/50',
  epic: 'bg-purple-500/30 text-purple-200 border border-purple-400/50',
  legendary: 'bg-amber-500/30 text-amber-200 border border-amber-400/60',
};

export const ChestModal: React.FC<ChestModalProps> = ({
  tier,
  result,
  confetti,
  audio,
  onClose,
}) => {
  const [opened, setOpened] = useState(false);
  const vis = TIER_VISUAL[tier];

  const handleOpen = () => {
    if (opened) return;
    setOpened(true);
    const isGrand = tier === 'gold' || result.highestRarity === 'legendary';
    audio.playChestOpen(isGrand);
    confetti.launchChestBurst(window.innerWidth / 2, window.innerHeight * 0.44, isGrand);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 backdrop-blur-sm p-5"
      onClick={opened ? onClose : handleOpen}
    >
      <div
        className="w-full max-w-md rounded-3xl bg-[#241b35] border border-white/15 p-6 text-center shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-xs font-bold uppercase tracking-widest text-amber-300/90 mb-1">
          {vis.title}
        </div>

        {!opened ? (
          <div className="py-6 flex flex-col items-center gap-5">
            <button
              type="button"
              onClick={handleOpen}
              className={`w-36 h-32 rounded-3xl bg-gradient-to-b ${vis.gradient} border-2 shadow-2xl ${vis.glow} flex flex-col items-center justify-center animate-chest-wobble cursor-pointer active:scale-95 transition-transform`}
            >
              <div className="w-24 h-3 rounded-full bg-black/30 mb-2" />
              <div className="w-8 h-8 rounded-lg bg-yellow-200/90 border-2 border-amber-900/50 shadow-inner" />
              <div className="w-20 h-2 rounded-full bg-black/20 mt-2" />
            </button>
            <p className="text-base font-semibold text-white/90">
              {PT_BR.victory.tapToOpen}
            </p>
            <button
              type="button"
              onClick={handleOpen}
              className="min-h-12 px-8 rounded-2xl bg-amber-400 text-[#1b1426] font-extrabold text-base shadow-lg active:scale-95 transition-transform"
            >
              {PT_BR.home.openChest}
            </button>
          </div>
        ) : (
          <div className="py-3 flex flex-col items-center gap-4">
            <div className="flex items-center gap-2 text-amber-300 font-extrabold text-lg">
              <Sparkles className="w-5 h-5" />
              <span>Recompensas!</span>
            </div>
            <div className="w-full space-y-2.5 max-h-64 overflow-y-auto py-1">
              {result.items.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 rounded-2xl bg-white/8 border border-white/10 px-4 py-3 text-left"
                >
                  <div>
                    <div className="font-bold text-white text-sm">{item.label}</div>
                    <span
                      className={`inline-block mt-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                        RARITY_BADGE[item.rarity]
                      }`}
                    >
                      {PT_BR.chests.rarity[item.rarity]}
                    </span>
                  </div>
                  <div className="text-lg font-black text-amber-300">
                    {item.kind === 'coins'
                      ? `+${item.amount}`
                      : item.kind === 'power'
                      ? '+1'
                      : '★'}
                  </div>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={onClose}
              className="w-full min-h-12 rounded-2xl bg-emerald-400 text-[#1b1426] font-extrabold text-base shadow-lg active:scale-95 transition-transform"
            >
              {PT_BR.victory.continue}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

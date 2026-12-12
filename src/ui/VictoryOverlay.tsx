import React, { useEffect, useState } from 'react';
import { Award, Coins, Gift, RotateCcw, ArrowRight, Grid } from 'lucide-react';
import type { AudioEngine } from '../game/audio/AudioEngine';
import { PT_BR } from '../i18n/pt-BR';
import type { ChestTier } from '../meta/chests';

interface VictoryOverlayProps {
  levelIndex: number;
  moves: number;
  par: number;
  stars: 1 | 2 | 3;
  coinsEarned: number;
  noPowersBonus: number;
  chestEarned: ChestTier | null;
  chestOpened: boolean;
  audio: AudioEngine;
  onOpenChest: () => void;
  onNext: () => void;
  onReplay: () => void;
  onWorlds: () => void;
}

export const VictoryOverlay: React.FC<VictoryOverlayProps> = ({
  levelIndex,
  moves,
  par,
  stars,
  coinsEarned,
  noPowersBonus,
  chestEarned,
  chestOpened,
  audio,
  onOpenChest,
  onNext,
  onReplay,
  onWorlds,
}) => {
  const [shownStars, setShownStars] = useState(0);
  const [shownCoins, setShownCoins] = useState(0);
  const [readyButtons, setReadyButtons] = useState(false);

  const isBoss = levelIndex % 10 === 0;
  const isPerfect = stars === 3 && noPowersBonus > 0;

  useEffect(() => {
    const timers: number[] = [];
    for (let s = 1; s <= stars; s++) {
      timers.push(
        window.setTimeout(() => {
          setShownStars(s);
          audio.playStar(s);
        }, 420 + s * 220)
      );
    }

    const coinSteps = 10;
    for (let c = 1; c <= coinSteps; c++) {
      timers.push(
        window.setTimeout(() => {
          setShownCoins(Math.round((coinsEarned * c) / coinSteps));
          if (c % 2 === 0) audio.playCoinTick(c);
        }, 1050 + c * 45)
      );
    }

    timers.push(
      window.setTimeout(() => {
        setReadyButtons(true);
      }, 1500)
    );

    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [stars, coinsEarned, audio]);

  const skipIntro = () => {
    setShownStars(stars);
    setShownCoins(coinsEarned);
    setReadyButtons(true);
  };

  return (
    <div
      className="fixed inset-0 z-30 flex flex-col items-center justify-between bg-black/45 p-5"
      style={{
        paddingTop: 'max(24px, env(safe-area-inset-top))',
        paddingBottom: 'max(24px, env(safe-area-inset-bottom))',
      }}
      onClick={() => {
        if (!readyButtons) skipIntro();
      }}
    >
      <div />

      <div
        className={`w-full max-w-md rounded-3xl bg-[#241b35]/95 backdrop-blur-md border ${
          isPerfect || isBoss ? 'border-amber-300/60' : 'border-white/15'
        } p-6 text-center shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-xs font-extrabold uppercase tracking-widest text-amber-300 mb-1">
          {PT_BR.hud.level} {levelIndex}
        </div>
        <h2 className="text-2xl font-black text-white">
          {isBoss
            ? PT_BR.victory.bossTitle
            : isPerfect
            ? PT_BR.victory.perfectTitle
            : PT_BR.victory.title}
        </h2>

        {/* Stars */}
        <div className="flex items-center justify-center gap-3 my-5">
          {[1, 2, 3].map((i) => {
            const lit = i <= shownStars;
            return (
              <div
                key={i}
                className={`w-14 h-14 rounded-2xl flex items-center justify-center text-3xl transition-all duration-300 ${
                  lit
                    ? 'bg-amber-400/20 text-amber-300 scale-110 shadow-lg shadow-amber-400/25 border border-amber-300/50'
                    : 'bg-white/5 text-white/20 scale-95 border border-white/10'
                }`}
              >
                ★
              </div>
            );
          })}
        </div>

        {/* Metrics */}
        <div className="grid grid-cols-2 gap-3 text-sm mb-4">
          <div className="rounded-2xl bg-white/6 px-3 py-2.5">
            <div className="text-white/60 text-xs">{PT_BR.victory.moves}</div>
            <div className="font-extrabold text-lg text-white">
              {moves} <span className="text-xs font-semibold text-white/50">/ {PT_BR.victory.par} {par}</span>
            </div>
          </div>
          <div className="rounded-2xl bg-white/6 px-3 py-2.5">
            <div className="text-white/60 text-xs">{PT_BR.victory.coinsEarned}</div>
            <div className="font-extrabold text-lg text-amber-300 flex items-center justify-center gap-1">
              <Coins className="w-4 h-4" />+{shownCoins}
            </div>
          </div>
        </div>

        {noPowersBonus > 0 && (
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 border border-emerald-400/40 px-3 py-1 text-xs font-bold text-emerald-200 mb-4">
            <Award className="w-3.5 h-3.5" />
            {PT_BR.victory.noPowersBonus} (+{noPowersBonus})
          </div>
        )}

        {chestEarned && !chestOpened && (
          <button
            type="button"
            onClick={onOpenChest}
            className="w-full min-h-14 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-400 text-[#1b1426] font-black text-base flex items-center justify-center gap-2.5 shadow-xl mb-3 animate-chest-wobble active:scale-95 transition-transform"
          >
            <Gift className="w-5 h-5" />
            <span>{PT_BR.victory.tapToOpen}</span>
          </button>
        )}

        <div className="flex flex-col gap-2.5 mt-2">
          <button
            type="button"
            onClick={onNext}
            className="w-full min-h-14 rounded-2xl bg-emerald-400 text-[#1b1426] font-black text-lg flex items-center justify-center gap-2 shadow-lg active:scale-95 transition-transform"
          >
            <span>{PT_BR.victory.next}</span>
            <ArrowRight className="w-5 h-5" />
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onReplay}
              className="min-h-12 rounded-2xl bg-white/10 text-white font-bold text-sm flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{PT_BR.victory.replay}</span>
            </button>
            <button
              type="button"
              onClick={onWorlds}
              className="min-h-12 rounded-2xl bg-white/10 text-white font-bold text-sm flex items-center justify-center gap-1.5 active:scale-95 transition-transform"
            >
              <Grid className="w-4 h-4" />
              <span>{PT_BR.victory.worlds}</span>
            </button>
          </div>
        </div>
      </div>

      {!readyButtons ? (
        <button
          type="button"
          onClick={skipIntro}
          className="min-h-11 px-5 rounded-xl bg-white/15 border border-white/15 text-white text-xs font-bold"
        >
          {PT_BR.victory.skip}
        </button>
      ) : (
        <div className="h-11" />
      )}
    </div>
  );
};

import React, { useState } from 'react';
import { ArrowLeft, Play, Shuffle } from 'lucide-react';
import type { Params } from '../engine';
import { PT_BR } from '../i18n/pt-BR';

interface ZenViewProps {
  onStartZen: (seed: number, params: Params) => void;
  onBack: () => void;
}

export const ZenView: React.FC<ZenViewProps> = ({ onStartZen, onBack }) => {
  const [seedText, setSeedText] = useState('774209');
  const [size, setSize] = useState(6);
  const [colors, setColors] = useState(4);

  const randomize = () => {
    setSeedText(String(Math.floor(100000 + Math.random() * 899999)));
  };

  const handlePlay = () => {
    const num = Math.abs(parseInt(seedText, 10) || 123456) >>> 0;
    const params: Params = {
      w: size,
      h: size,
      nBlocks: Math.max(4, Math.round(size * 1.6)),
      nColors: colors,
      shapeTier: size >= 7 ? 4 : 3,
      walls: size >= 7 ? 2 : 0,
      gatesPerColor: [1, 2],
      shuffle: 16,
      minExtra: 0.15,
      arrowP: 0.12,
      iceBlockP: 0,
      iceGateP: 0.15,
      minDist: 1,
    };
    onStartZen(num, params);
  };

  return (
    <div
      className="fixed inset-0 overflow-y-auto bg-[#1b1426] text-white"
      style={{
        paddingTop: 'max(16px, env(safe-area-inset-top))',
        paddingBottom: 'max(24px, env(safe-area-inset-bottom))',
      }}
    >
      <div className="max-w-lg mx-auto px-4 py-3 space-y-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="w-11 h-11 rounded-2xl bg-white/10 flex items-center justify-center"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-black">{PT_BR.zen.title}</h1>
            <p className="text-xs text-white/65">{PT_BR.zen.subtitle}</p>
          </div>
        </div>

        <div className="rounded-3xl bg-white/7 border border-white/12 p-5 space-y-5">
          <div>
            <label className="block text-xs font-bold uppercase text-white/65 mb-2">
              {PT_BR.zen.seedLabel}
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                inputMode="numeric"
                value={seedText}
                onChange={(e) => setSeedText(e.target.value.replace(/[^0-9]/g, ''))}
                className="flex-1 min-h-12 rounded-2xl bg-black/35 border border-white/15 px-4 font-mono font-bold text-white"
              />
              <button
                type="button"
                onClick={randomize}
                className="min-h-12 px-4 rounded-2xl bg-white/12 font-bold text-sm flex items-center gap-1.5"
              >
                <Shuffle className="w-4 h-4" />
                <span>{PT_BR.zen.randomSeed}</span>
              </button>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-white/65 mb-2">
              {PT_BR.zen.sizeLabel}: {size}×{size}
            </label>
            <div className="grid grid-cols-4 gap-2">
              {[5, 6, 7, 8].map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setSize(sz)}
                  className={`min-h-11 rounded-xl font-extrabold text-sm ${
                    size === sz
                      ? 'bg-teal-400 text-[#1b1426]'
                      : 'bg-white/10 text-white'
                  }`}
                >
                  {sz}×{sz}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold uppercase text-white/65 mb-2">
              {PT_BR.zen.colorsLabel}: {colors}
            </label>
            <div className="grid grid-cols-5 gap-2">
              {[2, 3, 4, 5, 6].map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColors(c)}
                  className={`min-h-11 rounded-xl font-extrabold text-sm ${
                    colors === c
                      ? 'bg-teal-400 text-[#1b1426]'
                      : 'bg-white/10 text-white'
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handlePlay}
            className="w-full min-h-14 rounded-2xl bg-teal-400 text-[#1b1426] font-black text-lg flex items-center justify-center gap-2 active:scale-95 transition-transform"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>{PT_BR.zen.playSeed}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

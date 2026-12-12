import React from 'react';
import { ArrowLeft, Coins, Hammer, KeyRound, Lightbulb, Rocket, Wind } from 'lucide-react';
import balance from '../config/balance.json';
import type { BlockStyleId, ConfettiStyleId, SoundPackId } from '../game/palette';
import { PT_BR } from '../i18n/pt-BR';
import type { PowerKey } from '../meta/chests';
import type { SaveProfile } from '../store/save';

interface ShopViewProps {
  profile: SaveProfile;
  onBuyPower: (power: PowerKey, price: number) => void;
  onBuyOrEquipCosmetic: (
    type: 'blockStyle' | 'confettiStyle' | 'soundPack',
    id: string,
    price: number
  ) => void;
  onBack: () => void;
}

const BLOCK_STYLES: { id: BlockStyleId; label: string }[] = [
  { id: 'wood', label: 'Madeira Laqueada' },
  { id: 'jelly', label: 'Geleia Brilhante' },
  { id: 'neon', label: 'Neon Escuro' },
  { id: 'crystal', label: 'Cristal' },
  { id: 'pixel', label: 'Pixel' },
  { id: 'gold', label: 'Ouro Nobre' },
];

const CONFETTI_STYLES: { id: ConfettiStyleId; label: string }[] = [
  { id: 'classic', label: 'Clássico' },
  { id: 'stars', label: 'Estrelas' },
  { id: 'shred', label: 'Papel Picado' },
  { id: 'petals', label: 'Pétalas' },
  { id: 'fireworks', label: 'Fogos' },
  { id: 'gold', label: 'Dourado' },
];

const SOUND_PACKS: { id: SoundPackId; label: string }[] = [
  { id: 'marimba', label: 'Marimba' },
  { id: 'bell', label: 'Sino' },
  { id: 'chiptune', label: 'Chiptune' },
  { id: 'wood', label: 'Madeira' },
];

export const ShopView: React.FC<ShopViewProps> = ({
  profile,
  onBuyPower,
  onBuyOrEquipCosmetic,
  onBack,
}) => {
  const powers: { key: PowerKey; label: string; price: number; icon: React.ReactNode }[] = [
    { key: 'hint', label: PT_BR.hud.hint, price: balance.powers.hint.price, icon: <Lightbulb className="w-5 h-5 text-amber-300" /> },
    { key: 'hammer', label: PT_BR.hud.hammer, price: balance.powers.hammer.price, icon: <Hammer className="w-5 h-5 text-orange-300" /> },
    { key: 'vacuum', label: PT_BR.hud.vacuum, price: balance.powers.vacuum.price, icon: <Wind className="w-5 h-5 text-sky-300" /> },
    { key: 'rocket', label: PT_BR.hud.rocket, price: balance.powers.rocket.price, icon: <Rocket className="w-5 h-5 text-rose-300" /> },
    { key: 'masterKey', label: PT_BR.hud.masterKey, price: balance.powers.masterKey.price, icon: <KeyRound className="w-5 h-5 text-emerald-300" /> },
  ];

  return (
    <div
      className="fixed inset-0 overflow-y-auto bg-[#1b1426] text-white"
      style={{
        paddingTop: 'max(16px, env(safe-area-inset-top))',
        paddingBottom: 'max(24px, env(safe-area-inset-bottom))',
      }}
    >
      <div className="max-w-2xl mx-auto px-4 py-3 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBack}
              className="w-11 h-11 rounded-2xl bg-white/10 flex items-center justify-center"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h1 className="text-2xl font-black">{PT_BR.shop.title}</h1>
          </div>
          <div className="h-11 px-3.5 rounded-2xl bg-white/10 flex items-center gap-2 font-extrabold text-amber-300">
            <Coins className="w-4 h-4" />
            <span>{profile.coins}</span>
          </div>
        </div>

        <section className="space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-white/70">
            {PT_BR.shop.powersSection}
          </h2>
          <div className="space-y-2.5">
            {powers.map((p) => (
              <div
                key={p.key}
                className="rounded-2xl bg-white/7 border border-white/10 px-4 py-3 flex items-center justify-between"
              >
                <div className="flex items-center gap-3">
                  {p.icon}
                  <div>
                    <div className="font-bold text-white">{p.label}</div>
                    <div className="text-xs text-white/60">
                      Estoque: {profile.powers[p.key]}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={profile.coins < p.price}
                  onClick={() => onBuyPower(p.key, p.price)}
                  className="min-h-11 px-4 rounded-xl bg-amber-400 disabled:bg-white/10 disabled:text-white/35 text-[#1b1426] font-extrabold text-sm flex items-center gap-1.5 active:scale-95"
                >
                  <Coins className="w-3.5 h-3.5" />
                  <span>{p.price}</span>
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="text-sm font-extrabold uppercase tracking-wider text-white/70">
            {PT_BR.shop.cosmeticsSection}
          </h2>

          <div className="grid grid-cols-2 gap-2.5">
            {BLOCK_STYLES.map((item) => {
              const owned = profile.unlockedCosmetics.blockStyle.includes(item.id);
              const equipped = profile.settings.blockStyle === item.id;
              const price = balance.cosmeticPrices.blockStyle;
              return (
                <CosmeticTile
                  key={item.id}
                  title={item.label}
                  category="Peças"
                  owned={owned}
                  equipped={equipped}
                  price={price}
                  coins={profile.coins}
                  onClick={() => onBuyOrEquipCosmetic('blockStyle', item.id, price)}
                />
              );
            })}
            {CONFETTI_STYLES.map((item) => {
              const owned = profile.unlockedCosmetics.confettiStyle.includes(item.id);
              const equipped = profile.settings.confettiStyle === item.id;
              const price = balance.cosmeticPrices.confettiStyle;
              return (
                <CosmeticTile
                  key={item.id}
                  title={item.label}
                  category="Confete"
                  owned={owned}
                  equipped={equipped}
                  price={price}
                  coins={profile.coins}
                  onClick={() => onBuyOrEquipCosmetic('confettiStyle', item.id, price)}
                />
              );
            })}
            {SOUND_PACKS.map((item) => {
              const owned = profile.unlockedCosmetics.soundPack.includes(item.id);
              const equipped = profile.settings.soundPack === item.id;
              const price = balance.cosmeticPrices.soundPack;
              return (
                <CosmeticTile
                  key={item.id}
                  title={item.label}
                  category="Som"
                  owned={owned}
                  equipped={equipped}
                  price={price}
                  coins={profile.coins}
                  onClick={() => onBuyOrEquipCosmetic('soundPack', item.id, price)}
                />
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};

const CosmeticTile: React.FC<{
  title: string;
  category: string;
  owned: boolean;
  equipped: boolean;
  price: number;
  coins: number;
  onClick: () => void;
}> = ({ title, category, owned, equipped, price, coins, onClick }) => (
  <button
    type="button"
    disabled={!owned && coins < price}
    onClick={onClick}
    className={`rounded-2xl p-3.5 border text-left flex flex-col justify-between min-h-24 transition-all active:scale-95 ${
      equipped
        ? 'bg-emerald-500/20 border-emerald-400/60'
        : owned
        ? 'bg-white/10 border-white/20'
        : 'bg-white/5 border-white/10'
    }`}
  >
    <div>
      <div className="text-[10px] font-bold uppercase tracking-wider text-white/55">
        {category}
      </div>
      <div className="font-bold text-sm text-white">{title}</div>
    </div>
    <div className="mt-2 text-xs font-extrabold">
      {equipped ? (
        <span className="text-emerald-300">{PT_BR.shop.equipped}</span>
      ) : owned ? (
        <span className="text-sky-300">{PT_BR.shop.equip}</span>
      ) : (
        <span className={coins >= price ? 'text-amber-300' : 'text-white/35'}>
          {price} moedas
        </span>
      )}
    </div>
  </button>
);

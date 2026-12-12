import React from 'react';
import {
  Calendar,
  Coins,
  Compass,
  Gift,
  Grid,
  Play,
  Settings,
  ShoppingBag,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { PT_BR } from '../i18n/pt-BR';
import { worldForLevel } from '../game/palette';
import type { SaveProfile } from '../store/save';

interface HomeViewProps {
  profile: SaveProfile;
  dailyDoneToday: boolean;
  onPlayAdventure: (levelIndex: number) => void;
  onPlayDaily: () => void;
  onOpenWorlds: () => void;
  onOpenZen: () => void;
  onOpenShop: () => void;
  onOpenCollection: () => void;
  onOpenSettings: () => void;
  onOpenQueuedChest: () => void;
  onExportBackup: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  profile,
  dailyDoneToday,
  onPlayAdventure,
  onPlayDaily,
  onOpenWorlds,
  onOpenZen,
  onOpenShop,
  onOpenCollection,
  onOpenSettings,
  onOpenQueuedChest,
  onExportBackup,
}) => {
  const totalStars = Object.values(profile.progress).reduce((acc, r) => acc + r.stars, 0);
  const currentWorld = worldForLevel(profile.highestLevel);
  const needsBackup =
    Object.keys(profile.progress).length >= 5 &&
    Date.now() - profile.lastBackupAt > 7 * 86400000;

  return (
    <div
      className="fixed inset-0 overflow-y-auto bg-gradient-to-b from-[#251a39] via-[#1b1426] to-[#120d1b] text-white"
      style={{
        paddingTop: 'max(16px, env(safe-area-inset-top))',
        paddingBottom: 'max(20px, env(safe-area-inset-bottom))',
      }}
    >
      <div className="max-w-2xl mx-auto px-5 py-3 flex flex-col gap-5 min-h-full justify-between">
        {/* Top bar */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-11 px-3.5 rounded-2xl bg-white/8 border border-white/12 flex items-center gap-2 font-extrabold text-amber-300">
              <Coins className="w-4 h-4" />
              <span>{profile.coins}</span>
            </div>
            <div className="h-11 px-3.5 rounded-2xl bg-white/8 border border-white/12 flex items-center gap-1.5 font-extrabold text-yellow-200">
              <span>★</span>
              <span>{totalStars}</span>
            </div>
          </div>

          <button
            type="button"
            aria-label={PT_BR.home.settings}
            onClick={onOpenSettings}
            className="w-11 h-11 rounded-2xl bg-white/10 border border-white/12 flex items-center justify-center active:scale-95 transition-transform"
          >
            <Settings className="w-5 h-5" />
          </button>
        </div>

        {/* Hero Logo & Primary Play CTA */}
        <div className="flex flex-col items-center text-center my-2">
          <div className="flex items-center gap-2 mb-3 animate-float-slow">
            <div className="w-9 h-9 rounded-xl bg-[#ef476f] shadow-lg border-t-2 border-white/40" />
            <div className="w-11 h-11 rounded-xl bg-[#ffd166] shadow-lg border-t-2 border-white/45 -mt-2" />
            <div className="w-9 h-9 rounded-xl bg-[#06d6a0] shadow-lg border-t-2 border-white/40" />
          </div>
          <h1 className="text-4xl sm:text-5xl font-black tracking-tight text-white">
            {PT_BR.appName}
          </h1>
          <p className="text-xs sm:text-sm font-semibold text-white/60 mt-1">
            {PT_BR.tagline}
          </p>

          <button
            type="button"
            onClick={() => onPlayAdventure(profile.highestLevel)}
            className="mt-6 w-full max-w-sm min-h-16 rounded-3xl bg-gradient-to-r from-emerald-400 to-teal-300 text-[#151020] font-black text-xl shadow-2xl shadow-emerald-500/25 flex items-center justify-center gap-3 active:scale-95 transition-transform"
          >
            <Play className="w-7 h-7 fill-current" />
            <div className="text-left leading-tight">
              <div>
                {PT_BR.home.play} • {PT_BR.home.levelLabel} {profile.highestLevel}
              </div>
              <div className="text-xs font-bold opacity-75">
                Mundo {currentWorld.id}: {currentWorld.name}
              </div>
            </div>
          </button>
        </div>

        {/* Queued Chests Banner */}
        {profile.chestQueue.length > 0 && (
          <button
            type="button"
            onClick={onOpenQueuedChest}
            className="w-full max-w-md mx-auto rounded-2xl bg-gradient-to-r from-amber-500/25 to-orange-500/25 border border-amber-300/50 px-4 py-3 flex items-center justify-between active:scale-98 transition-transform"
          >
            <div className="flex items-center gap-3">
              <Gift className="w-6 h-6 text-amber-300 animate-chest-wobble" />
              <div className="text-left">
                <div className="text-sm font-extrabold text-white">
                  {PT_BR.home.chestsReady} ({profile.chestQueue.length})
                </div>
                <div className="text-xs text-amber-200/80">{PT_BR.home.openChest}</div>
              </div>
            </div>
            <span className="px-3 py-1.5 rounded-xl bg-amber-400 text-[#1b1426] text-xs font-black">
              Abrir
            </span>
          </button>
        )}

        {needsBackup && (
          <div className="w-full max-w-md mx-auto rounded-2xl bg-sky-500/15 border border-sky-400/35 px-4 py-2.5 flex items-center justify-between gap-3">
            <span className="text-xs font-bold text-sky-100">{PT_BR.home.backupReminder}</span>
            <button
              type="button"
              onClick={onExportBackup}
              className="min-h-9 px-3 rounded-xl bg-sky-400 text-[#1b1426] text-xs font-black shrink-0"
            >
              {PT_BR.home.exportNow}
            </button>
          </div>
        )}

        {/* Secondary Cards Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <MenuCard
            icon={<Calendar className="w-5 h-5 text-fuchsia-300" />}
            title={PT_BR.home.daily}
            sub={
              dailyDoneToday
                ? `${PT_BR.home.dailyDone} • ${profile.dailyStreak} ${PT_BR.home.days}`
                : `${PT_BR.home.streak}: ${profile.dailyStreak} ${PT_BR.home.days}`
            }
            accent={dailyDoneToday ? 'border-emerald-400/40' : 'border-fuchsia-400/35'}
            onClick={onPlayDaily}
          />
          <MenuCard
            icon={<Grid className="w-5 h-5 text-sky-300" />}
            title={PT_BR.home.worlds}
            sub={`10 mundos • ${totalStars} ★`}
            onClick={onOpenWorlds}
          />
          <MenuCard
            icon={<Compass className="w-5 h-5 text-teal-300" />}
            title={PT_BR.home.zen}
            sub="Semente livre"
            onClick={onOpenZen}
          />
          <MenuCard
            icon={<ShoppingBag className="w-5 h-5 text-amber-300" />}
            title={PT_BR.home.shop}
            sub="Poderes & estilos"
            onClick={onOpenShop}
          />
          <MenuCard
            icon={<Trophy className="w-5 h-5 text-yellow-300" />}
            title={PT_BR.home.collection}
            sub={`${profile.collection.length}/12 peças`}
            onClick={onOpenCollection}
          />
          <MenuCard
            icon={<Sparkles className="w-5 h-5 text-indigo-300" />}
            title={PT_BR.home.settings}
            sub="Som, cores & backup"
            onClick={onOpenSettings}
          />
        </div>
      </div>
    </div>
  );
};

const MenuCard: React.FC<{
  icon: React.ReactNode;
  title: string;
  sub: string;
  accent?: string;
  onClick: () => void;
}> = ({ icon, title, sub, accent = 'border-white/12', onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`min-h-20 rounded-2xl bg-white/7 hover:bg-white/12 border ${accent} p-3.5 text-left flex flex-col justify-between active:scale-95 transition-all`}
  >
    <div className="flex items-center justify-between">
      {icon}
    </div>
    <div>
      <div className="font-extrabold text-sm text-white leading-tight">{title}</div>
      <div className="text-[11px] text-white/60 mt-0.5 truncate">{sub}</div>
    </div>
  </button>
);

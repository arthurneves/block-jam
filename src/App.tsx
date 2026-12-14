import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { ADVENTURE_SEED } from './config/prebuilt';
import type { Params } from './engine';
import { AudioEngine } from './game/audio/AudioEngine';
import { ConfettiSystem } from './game/Confetti';
import type { HudSnapshot } from './game/GameLoop';
import type { BlockStyleId, ConfettiStyleId, SoundPackId } from './game/palette';
import { PT_BR } from './i18n/pt-BR';
import {
  createChestRng,
  rollChest,
  type ChestRollResult,
  type ChestTier,
  type PowerKey,
} from './meta/chests';
import {
  computeUpdatedStreak,
  dailyLevelIndex,
  dailySeedForDate,
  localDateKey,
} from './meta/daily';
import { applyCoinSpend, calculateStars, calculateWinCoins, decideVictoryChest } from './meta/economy';
import {
  createInitialProfile,
  exportProfileBackup,
  loadProfile,
  requestPersistentStorage,
  saveProfile,
  type PlayerSettings,
  type SaveProfile,
} from './store/save';
import { ChestModal } from './ui/ChestModal';
import { CollectionView } from './ui/CollectionView';
import { DailyView } from './ui/DailyView';
import { GalleryView } from './ui/GalleryView';
import { HomeView } from './ui/HomeView';
import { PlayView } from './ui/PlayView';
import { SettingsView } from './ui/SettingsView';
import { ShopView } from './ui/ShopView';
import { VictoryOverlay } from './ui/VictoryOverlay';
import { WorldsView } from './ui/WorldsView';
import { ZenView } from './ui/ZenView';

type Screen = 'home' | 'daily' | 'worlds' | 'play' | 'shop' | 'collection' | 'zen' | 'settings' | 'gallery';

interface PlayTarget {
  mode: 'adventure' | 'daily' | 'zen';
  levelIndex: number;
  seed: number;
  runKey: number;
  dailyDateKey?: string;
  customParams?: Params;
}

interface VictoryState {
  levelIndex: number;
  moves: number;
  par: number;
  stars: 1 | 2 | 3;
  coinsEarned: number;
  noPowersBonus: number;
  chestEarned: ChestTier | null;
  chestOpened: boolean;
}

export function App() {
  const [profile, setProfile] = useState<SaveProfile | null>(null);
  const [screen, setScreen] = useState<Screen>(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('gallery') === '1'
      ? 'gallery'
      : 'home'
  );
  const [playTarget, setPlayTarget] = useState<PlayTarget>({
    mode: 'adventure',
    levelIndex: 1,
    seed: ADVENTURE_SEED,
    runKey: 1,
  });
  const [victory, setVictory] = useState<VictoryState | null>(null);
  const [activeChest, setActiveChest] = useState<{
    tier: ChestTier;
    result: ChestRollResult;
  } | null>(null);

  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisterError() {
      // ignore SW registration failure in non-HTTPS or restricted preview frames
    },
  });

  const audio = useMemo(() => new AudioEngine(), []);
  const confetti = useMemo(() => new ConfettiSystem(), []);
  const profileRef = useRef<SaveProfile | null>(null);

  useEffect(() => {
    loadProfile().then((loaded) => {
      profileRef.current = loaded;
      setProfile(loaded);
      audio.setSettings({
        sound: loaded.settings.sound,
        music: loaded.settings.music,
        pack: loaded.settings.soundPack,
      });
    });
  }, [audio]);

  const commitProfile = useCallback((updater: (prev: SaveProfile) => SaveProfile) => {
    setProfile((prev) => {
      if (!prev) return prev;
      const next = updater(prev);
      profileRef.current = next;
      void saveProfile(next);
      return next;
    });
  }, []);

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden' && profileRef.current) {
        void saveProfile(profileRef.current);
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  if (!profile) {
    return <div className="fixed inset-0 bg-[#1b1426]" />;
  }

  const todayKey = localDateKey();
  const dailyDoneToday = profile.dailyCompleted.includes(todayKey);

  const handleQuickExportBackup = () => {
    const json = exportProfileBackup(profile);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `block-jam-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    commitProfile((p) => ({ ...p, lastBackupAt: Date.now() }));
  };

  const startAdventure = (levelIndex: number) => {
    audio.unlock();
    audio.playUiClick();
    setVictory(null);
    // Adventure levels use one fixed seed (the same level N on every device), which allows pre-built levels
    setPlayTarget((prev) => ({
      mode: 'adventure',
      levelIndex,
      seed: ADVENTURE_SEED,
      runKey: prev.runKey + 1,
    }));
    setScreen('play');
  };

  const startDailyDate = (dateKey: string) => {
    audio.unlock();
    audio.playUiClick();
    setVictory(null);
    const seed = dailySeedForDate(dateKey);
    const idx = dailyLevelIndex(dateKey);
    setPlayTarget((prev) => ({
      mode: 'daily',
      levelIndex: idx,
      seed,
      dailyDateKey: dateKey,
      runKey: prev.runKey + 1,
    }));
    setScreen('play');
  };

  const startZen = (seed: number, params: Params) => {
    audio.unlock();
    audio.playUiClick();
    setVictory(null);
    setPlayTarget((prev) => ({
      mode: 'zen',
      levelIndex: 10,
      seed,
      runKey: prev.runKey + 1,
      customParams: params,
    }));
    setScreen('play');
  };

  const handleConsumePower = (power: PowerKey, coinCost?: number): boolean => {
    if (coinCost !== undefined) {
      const spend = applyCoinSpend(profile.coins, coinCost);
      if (!spend.ok) return false;
      commitProfile((p) => ({ ...p, coins: applyCoinSpend(p.coins, coinCost).coins }));
      return true;
    }
    if (power === 'hint') return true;
    if (profile.powers[power] <= 0) return false;
    commitProfile((p) => ({
      ...p,
      powers: { ...p.powers, [power]: Math.max(0, p.powers[power] - 1) },
    }));
    return true;
  };

  const handleLevelWon = (snap: HudSnapshot) => {
    const stars = calculateStars(snap.moves, snap.par);
    const coinBreakdown =
      playTarget.mode === 'zen'
        ? { total: 0, noPowersBonus: 0 }
        : calculateWinCoins(snap.levelIndex, stars, snap.usedPower);

    const activeDateKey = playTarget.dailyDateKey ?? todayKey;
    const alreadyDoneDate = profile.dailyCompleted.includes(activeDateKey);

    let chestEarned: ChestTier | null = null;
    if (playTarget.mode === 'daily') {
      chestEarned = alreadyDoneDate ? 'wood' : 'daily';
    } else if (playTarget.mode === 'adventure') {
      chestEarned = decideVictoryChest(snap.levelIndex, profile.winStreak + 1, stars);
    }

    commitProfile((p) => {
      const nextProgress = { ...p.progress };
      let nextHighest = p.highestLevel;
      let nextDailyCompleted = p.dailyCompleted;
      let nextStreak = p.dailyStreak;
      let nextLastDaily = p.lastDailyDate;
      const nextQueue = chestEarned ? [...p.chestQueue, chestEarned] : [...p.chestQueue];

      if (playTarget.mode === 'adventure') {
        const prevRec = nextProgress[snap.levelIndex];
        nextProgress[snap.levelIndex] = {
          stars: Math.max(prevRec?.stars ?? 0, stars),
          bestMoves: prevRec ? Math.min(prevRec.bestMoves, snap.moves) : snap.moves,
          noPowers: (prevRec?.noPowers ?? false) || !snap.usedPower,
        };
        if (snap.levelIndex >= nextHighest) {
          nextHighest = snap.levelIndex + 1;
        }
        if (Object.keys(nextProgress).length === 3) {
          void requestPersistentStorage();
        }
      } else if (playTarget.mode === 'daily' && !p.dailyCompleted.includes(activeDateKey)) {
        nextDailyCompleted = [...p.dailyCompleted.slice(-29), activeDateKey];
        if (activeDateKey === todayKey) {
          nextStreak = computeUpdatedStreak(p.lastDailyDate, p.dailyStreak, todayKey);
          nextLastDaily = todayKey;
          // 7-day streak milestone awards extra silver chest
          if (nextStreak > 0 && nextStreak % 7 === 0) {
            nextQueue.push('silver');
          }
        }
      }

      return {
        ...p,
        coins: p.coins + coinBreakdown.total,
        highestLevel: nextHighest,
        progress: nextProgress,
        winStreak: stars === 3 ? p.winStreak + 1 : 0,
        chestQueue: nextQueue,
        dailyCompleted: nextDailyCompleted,
        dailyStreak: nextStreak,
        lastDailyDate: nextLastDaily,
      };
    });

    setVictory({
      levelIndex: snap.levelIndex,
      moves: snap.moves,
      par: snap.par,
      stars,
      coinsEarned: coinBreakdown.total,
      noPowersBonus: coinBreakdown.noPowersBonus,
      chestEarned,
      chestOpened: false,
    });
  };

  const openChestFromQueue = (fromVictory: boolean) => {
    audio.unlock();
    const tier = profile.chestQueue[0];
    if (!tier) return;
    const rng = createChestRng(profile.profileSeed, profile.chestsOpened);
    const result = rollChest(tier, profile.pity, rng, profile.collection);

    commitProfile((p) => {
      let addCoins = 0;
      const nextPowers = { ...p.powers };
      const nextCollection = [...p.collection];
      const nextBlockStyles = [...p.unlockedCosmetics.blockStyle];
      const nextConfettiStyles = [...p.unlockedCosmetics.confettiStyle];
      const nextSoundPacks = [...p.unlockedCosmetics.soundPack];

      for (const item of result.items) {
        if (item.kind === 'coins' && item.amount) {
          addCoins += item.amount;
        } else if (item.kind === 'power' && item.power) {
          nextPowers[item.power] = (nextPowers[item.power] ?? 0) + (item.amount ?? 1);
        } else if (item.kind === 'collection' && item.pieceId) {
          if (item.duplicateCoins) {
            addCoins += item.duplicateCoins;
          } else if (!nextCollection.includes(item.pieceId)) {
            nextCollection.push(item.pieceId);
          }
        } else if (item.kind === 'cosmetic' && item.cosmeticType && item.cosmeticId) {
          if (item.cosmeticType === 'blockStyle') {
            const id = item.cosmeticId as BlockStyleId;
            if (!nextBlockStyles.includes(id)) nextBlockStyles.push(id);
            else addCoins += 40;
          } else if (item.cosmeticType === 'confettiStyle') {
            const id = item.cosmeticId as ConfettiStyleId;
            if (!nextConfettiStyles.includes(id)) nextConfettiStyles.push(id);
            else addCoins += 40;
          } else if (item.cosmeticType === 'soundPack') {
            const id = item.cosmeticId as SoundPackId;
            if (!nextSoundPacks.includes(id)) nextSoundPacks.push(id);
            else addCoins += 40;
          }
        }
      }

      return {
        ...p,
        coins: p.coins + addCoins,
        powers: nextPowers,
        collection: nextCollection,
        unlockedCosmetics: {
          blockStyle: nextBlockStyles,
          confettiStyle: nextConfettiStyles,
          soundPack: nextSoundPacks,
        },
        chestQueue: p.chestQueue.slice(1),
        chestsOpened: p.chestsOpened + 1,
        pity: result.newCounters,
      };
    });

    if (fromVictory) {
      setVictory((v) => (v ? { ...v, chestOpened: true } : v));
    }
    setActiveChest({ tier, result });
  };

  const handleUpdateSettings = (patch: Partial<PlayerSettings>) => {
    commitProfile((p) => {
      const nextSettings = { ...p.settings, ...patch };
      audio.setSettings({
        sound: nextSettings.sound,
        music: nextSettings.music,
        pack: nextSettings.soundPack,
      });
      return { ...p, settings: nextSettings };
    });
  };

  const handleBuyPower = (power: PowerKey, price: number) => {
    audio.unlock();
    const spend = applyCoinSpend(profile.coins, price);
    if (!spend.ok) return;
    audio.playCoinTick(2);
    commitProfile((p) => {
      const res = applyCoinSpend(p.coins, price);
      if (!res.ok) return p;
      return {
        ...p,
        coins: res.coins,
        powers: { ...p.powers, [power]: p.powers[power] + 1 },
      };
    });
  };

  const handleBuyOrEquipCosmetic = (
    type: 'blockStyle' | 'confettiStyle' | 'soundPack',
    id: string,
    price: number
  ) => {
    audio.unlock();
    audio.playUiClick();
    const list = profile.unlockedCosmetics[type] as string[];
    const owned = list.includes(id);
    if (!owned && profile.coins < price) return;

    commitProfile((p) => {
      const nextCos = { ...p.unlockedCosmetics };
      let nextCoins = p.coins;
      if (!owned) {
        const res = applyCoinSpend(p.coins, price);
        if (!res.ok) return p;
        nextCoins = res.coins;
        if (type === 'blockStyle') {
          nextCos.blockStyle = [...nextCos.blockStyle, id as BlockStyleId];
        } else if (type === 'confettiStyle') {
          nextCos.confettiStyle = [...nextCos.confettiStyle, id as ConfettiStyleId];
        } else {
          nextCos.soundPack = [...nextCos.soundPack, id as SoundPackId];
        }
      }
      const nextSettings = { ...p.settings, [type]: id };
      audio.setSettings({
        sound: nextSettings.sound,
        music: nextSettings.music,
        pack: nextSettings.soundPack,
      });
      return {
        ...p,
        coins: nextCoins,
        unlockedCosmetics: nextCos,
        settings: nextSettings,
      };
    });
  };

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#1b1426]">
      {/* PWA Update Banner - shown ONLY outside active puzzle gameplay */}
      {needRefresh && screen !== 'play' && (
        <div
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md rounded-2xl bg-[#241b35] border border-emerald-400/50 px-4 py-3 shadow-2xl flex items-center justify-between gap-3"
          style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
        >
          <span className="text-xs font-bold text-white">{PT_BR.pwa.updateReady}</span>
          <button
            type="button"
            onClick={() => updateServiceWorker(true)}
            className="min-h-9 px-3 rounded-xl bg-emerald-400 text-[#1b1426] text-xs font-black flex items-center gap-1.5 shrink-0"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>{PT_BR.pwa.updateApply}</span>
          </button>
        </div>
      )}

      {screen === 'home' && (
        <HomeView
          profile={profile}
          dailyDoneToday={dailyDoneToday}
          onPlayAdventure={startAdventure}
          onPlayDaily={() => {
            audio.unlock();
            audio.playUiClick();
            setScreen('daily');
          }}
          onOpenWorlds={() => {
            audio.unlock();
            audio.playUiClick();
            setScreen('worlds');
          }}
          onOpenZen={() => {
            audio.unlock();
            audio.playUiClick();
            setScreen('zen');
          }}
          onOpenShop={() => {
            audio.unlock();
            audio.playUiClick();
            setScreen('shop');
          }}
          onOpenCollection={() => {
            audio.unlock();
            audio.playUiClick();
            setScreen('collection');
          }}
          onOpenSettings={() => {
            audio.unlock();
            audio.playUiClick();
            setScreen('settings');
          }}
          onOpenQueuedChest={() => openChestFromQueue(false)}
          onExportBackup={handleQuickExportBackup}
        />
      )}

      {screen === 'daily' && (
        <DailyView
          profile={profile}
          onPlayDate={startDailyDate}
          onBack={() => setScreen('home')}
        />
      )}

      {screen === 'worlds' && (
        <WorldsView
          profile={profile}
          onSelectLevel={startAdventure}
          onUnlockWorldCoins={(worldId, cost) => {
            const spend = applyCoinSpend(profile.coins, cost);
            if (!spend.ok) return;
            audio.playChestOpen(false);
            commitProfile((p) => {
              const res = applyCoinSpend(p.coins, cost);
              if (!res.ok) return p;
              return {
                ...p,
                coins: res.coins,
                unlockedWorlds: [...p.unlockedWorlds, worldId],
              };
            });
          }}
          onBack={() => setScreen('home')}
        />
      )}

      {screen === 'shop' && (
        <ShopView
          profile={profile}
          onBuyPower={handleBuyPower}
          onBuyOrEquipCosmetic={handleBuyOrEquipCosmetic}
          onBack={() => setScreen('home')}
        />
      )}

      {screen === 'collection' && (
        <CollectionView profile={profile} onBack={() => setScreen('home')} />
      )}

      {screen === 'zen' && (
        <ZenView onStartZen={startZen} onBack={() => setScreen('home')} />
      )}

      {screen === 'settings' && (
        <SettingsView
          profile={profile}
          onUpdateSettings={handleUpdateSettings}
          onImportProfile={(next) => {
            profileRef.current = next;
            setProfile(next);
            void saveProfile(next);
          }}
          onBackupExported={() => commitProfile((p) => ({ ...p, lastBackupAt: Date.now() }))}
          onResetAll={() => {
            const fresh = createInitialProfile();
            profileRef.current = fresh;
            setProfile(fresh);
            void saveProfile(fresh);
          }}
          onBack={() => setScreen('home')}
        />
      )}

      {screen === 'gallery' && (
        <GalleryView profile={profile} confetti={confetti} onBack={() => setScreen('home')} />
      )}

      {screen === 'play' && (
        <PlayView
          key={playTarget.runKey}
          levelIndex={playTarget.levelIndex}
          seed={playTarget.seed}
          modeLabel={
            playTarget.mode === 'daily'
              ? `${PT_BR.hud.daily} ${playTarget.dailyDateKey?.slice(5) ?? ''}`
              : playTarget.mode === 'zen'
              ? `${PT_BR.hud.zen} #${playTarget.seed}`
              : undefined
          }
          customParams={playTarget.customParams}
          profile={profile}
          audio={audio}
          confetti={confetti}
          onConsumePower={handleConsumePower}
          onLevelWon={handleLevelWon}
          onExit={() => {
            setVictory(null);
            confetti.clear();
            setScreen('home');
          }}
        />
      )}

      {screen === 'play' && victory && (
        <VictoryOverlay
          levelIndex={victory.levelIndex}
          moves={victory.moves}
          par={victory.par}
          stars={victory.stars}
          coinsEarned={victory.coinsEarned}
          noPowersBonus={victory.noPowersBonus}
          chestEarned={victory.chestEarned}
          chestOpened={victory.chestOpened}
          audio={audio}
          onOpenChest={() => openChestFromQueue(true)}
          onNext={() => {
            confetti.clear();
            if (playTarget.mode === 'zen') {
              startZen((playTarget.seed + 7919) >>> 0, playTarget.customParams!);
            } else if (playTarget.mode === 'daily') {
              setVictory(null);
              setScreen('daily');
            } else {
              startAdventure(playTarget.levelIndex + 1);
            }
          }}
          onReplay={() => {
            confetti.clear();
            setVictory(null);
            setPlayTarget((prev) => ({ ...prev, runKey: prev.runKey + 1 }));
          }}
          onWorlds={() => {
            confetti.clear();
            setVictory(null);
            setScreen('worlds');
          }}
        />
      )}

      {activeChest && (
        <ChestModal
          tier={activeChest.tier}
          result={activeChest.result}
          confetti={confetti}
          audio={audio}
          onClose={() => setActiveChest(null)}
        />
      )}
    </div>
  );
}

export default App;

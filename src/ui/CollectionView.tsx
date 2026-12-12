import React from 'react';
import { ArrowLeft, Trophy } from 'lucide-react';
import { PT_BR } from '../i18n/pt-BR';
import { COLLECTION_PIECES } from '../meta/chests';
import type { SaveProfile } from '../store/save';

export const CollectionView: React.FC<{
  profile: SaveProfile;
  onBack: () => void;
}> = ({ profile, onBack }) => {
  return (
    <div
      className="fixed inset-0 overflow-y-auto bg-[#1b1426] text-white"
      style={{
        paddingTop: 'max(16px, env(safe-area-inset-top))',
        paddingBottom: 'max(24px, env(safe-area-inset-bottom))',
      }}
    >
      <div className="max-w-2xl mx-auto px-4 py-3 space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="w-11 h-11 rounded-2xl bg-white/10 flex items-center justify-center"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-2xl font-black">{PT_BR.collection.title}</h1>
            <p className="text-xs text-white/65">
              {profile.collection.length} / {COLLECTION_PIECES.length}{' '}
              {PT_BR.collection.unlockedCount}
            </p>
          </div>
        </div>

        <p className="text-xs text-white/60 bg-white/6 rounded-2xl px-4 py-2.5">
          {PT_BR.collection.duplicatesNote}
        </p>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          {COLLECTION_PIECES.map((piece) => {
            const unlocked = profile.collection.includes(piece.id);
            return (
              <div
                key={piece.id}
                className={`rounded-2xl p-4 border flex flex-col justify-between min-h-28 ${
                  unlocked
                    ? 'bg-gradient-to-br from-amber-500/20 to-purple-500/20 border-amber-300/40'
                    : 'bg-white/4 border-white/10 opacity-55'
                }`}
              >
                <div className="flex items-center justify-between">
                  <Trophy
                    className={`w-5 h-5 ${unlocked ? 'text-amber-300' : 'text-white/30'}`}
                  />
                  <span className="text-[11px] text-amber-300">
                    {'★'.repeat(piece.stars)}
                  </span>
                </div>
                <div>
                  <div className="text-[10px] font-bold uppercase text-white/55">
                    {piece.album}
                  </div>
                  <div className="font-extrabold text-sm text-white">
                    {unlocked ? piece.name : '???'}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

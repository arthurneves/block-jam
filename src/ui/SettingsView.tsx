import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Download, Trash2, Upload } from 'lucide-react';
import { GEN_VERSION } from '../engine';
import { PT_BR } from '../i18n/pt-BR';
import {
  checkPersistentStorage,
  exportProfileBackup,
  parseProfileBackup,
  type PlayerSettings,
  type SaveProfile,
} from '../store/save';
import {
  clearSessions,
  downloadSessions,
  isTestMode,
  loadSessions,
  setTestMode,
} from '../store/testlog';

import { PWAInstallCard } from './PWAInstallBanner';

interface SettingsViewProps {
  profile: SaveProfile;
  onUpdateSettings: (patch: Partial<PlayerSettings>) => void;
  onImportProfile: (next: SaveProfile) => void;
  onBackupExported: () => void;
  onResetAll: () => void;
  onBack: () => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  profile,
  onUpdateSettings,
  onImportProfile,
  onBackupExported,
  onResetAll,
  onBack,
}) => {
  const [persisted, setPersisted] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [testOn, setTestOn] = useState(isTestMode);
  const [testCount, setTestCount] = useState(() => loadSessions().length);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    checkPersistentStorage().then(setPersisted);
  }, []);

  const handleExport = () => {
    const json = exportProfileBackup(profile);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `block-jam-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onBackupExported();
    setStatusMsg('Backup exportado!');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const parsed = parseProfileBackup(text);
    if (!parsed) {
      setStatusMsg('Arquivo de backup inválido.');
      return;
    }
    onImportProfile(parsed);
    setStatusMsg('Progresso restaurado com sucesso!');
  };

  const s = profile.settings;

  return (
    <div
      className="fixed inset-0 overflow-y-auto bg-[#1b1426] text-white"
      style={{
        paddingTop: 'max(16px, env(safe-area-inset-top))',
        paddingBottom: 'max(28px, env(safe-area-inset-bottom))',
      }}
    >
      <div className="max-w-xl mx-auto px-4 py-3 space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="w-11 h-11 rounded-2xl bg-white/10 flex items-center justify-center"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <h1 className="text-2xl font-black">{PT_BR.settings.title}</h1>
        </div>

        <div className="rounded-3xl bg-white/6 border border-white/12 divide-y divide-white/10">
          <ToggleRow
            label={PT_BR.settings.sound}
            value={s.sound}
            onChange={(v) => onUpdateSettings({ sound: v })}
          />
          <ToggleRow
            label={PT_BR.settings.music}
            value={s.music}
            onChange={(v) => onUpdateSettings({ music: v })}
          />
          <ToggleRow
            label={PT_BR.settings.reducedMotion}
            value={s.reducedMotion}
            onChange={(v) => onUpdateSettings({ reducedMotion: v })}
          />
          <ToggleRow
            label={PT_BR.settings.colorblind}
            value={s.colorblind}
            onChange={(v) => onUpdateSettings({ colorblind: v })}
          />
          <div className="px-4 py-3.5 flex items-center justify-between gap-3">
            <span className="font-bold text-sm">{PT_BR.settings.dominantHand}</span>
            <div className="flex gap-2">
              {(['left', 'right'] as const).map((hand) => (
                <button
                  key={hand}
                  type="button"
                  onClick={() => onUpdateSettings({ dominantHand: hand })}
                  className={`min-h-10 px-3.5 rounded-xl text-xs font-extrabold ${
                    s.dominantHand === hand
                      ? 'bg-amber-400 text-[#1b1426]'
                      : 'bg-white/10 text-white'
                  }`}
                >
                  {hand === 'left' ? PT_BR.settings.leftHand : PT_BR.settings.rightHand}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="rounded-3xl bg-white/6 border border-white/12 p-4 space-y-3">
          <div className="text-xs font-extrabold uppercase tracking-wider text-white/65">
            {PT_BR.settings.backupTitle}
          </div>
          <div className="text-xs text-white/70 flex justify-between">
            <span>{PT_BR.settings.storageStatus}:</span>
            <strong className={persisted ? 'text-emerald-300' : 'text-amber-300'}>
              {persisted ? PT_BR.settings.storageGranted : PT_BR.settings.storageNotGranted}
            </strong>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={handleExport}
              className="min-h-12 rounded-2xl bg-sky-500/20 border border-sky-400/40 text-sky-200 font-bold text-sm flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              <span>{PT_BR.settings.exportBackup}</span>
            </button>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="min-h-12 rounded-2xl bg-white/10 border border-white/15 text-white font-bold text-sm flex items-center justify-center gap-2"
            >
              <Upload className="w-4 h-4" />
              <span>{PT_BR.settings.importBackup}</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={handleImportFile}
            />
          </div>

          {statusMsg && (
            <div className="text-xs font-bold text-emerald-300 text-center pt-1">
              {statusMsg}
            </div>
          )}
        </div>

        <div className="rounded-3xl bg-white/6 border border-white/12 divide-y divide-white/10">
          <ToggleRow
            label="Modo de teste"
            value={testOn}
            onChange={(v) => {
              setTestMode(v);
              setTestOn(v);
              setTestCount(loadSessions().length);
            }}
          />
          <div className="px-4 py-3.5 space-y-3">
            <div className="text-xs text-white/70">
              Registra movimentos, tempos, dicas e poderes de cada fase e pede uma nota de dificuldade ao vencer. A
              mudança vale a partir da próxima fase aberta.
            </div>
            <div className="text-xs text-white/70 flex justify-between">
              <span>Sessões registradas:</span>
              <strong className="text-amber-300">{testCount}</strong>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={testCount === 0}
                onClick={() => {
                  downloadSessions();
                  setStatusMsg('Log de teste exportado!');
                }}
                className="min-h-12 rounded-2xl bg-sky-500/20 border border-sky-400/40 text-sky-200 font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40"
              >
                <Download className="w-4 h-4" />
                <span>Exportar log (JSON)</span>
              </button>
              <button
                type="button"
                disabled={testCount === 0}
                onClick={() => {
                  clearSessions();
                  setTestCount(0);
                  setStatusMsg('Log de teste limpo.');
                }}
                className="min-h-12 rounded-2xl bg-rose-500/20 border border-rose-400/40 text-rose-200 font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-40"
              >
                <Trash2 className="w-4 h-4" />
                <span>Limpar log</span>
              </button>
            </div>
          </div>
        </div>

        <PWAInstallCard />

        <div className="rounded-3xl bg-white/6 border border-white/12 p-4 flex items-center justify-between">
          <div className="text-xs text-white/60">
            {PT_BR.settings.version} 1.0 • Motor v{GEN_VERSION}
          </div>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-10 px-3.5 rounded-xl bg-rose-500/20 text-rose-300 text-xs font-bold flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{PT_BR.settings.resetProgress}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetAll();
                  setConfirmReset(false);
                  setStatusMsg('Progresso zerado.');
                }}
                className="min-h-10 px-3 rounded-xl bg-rose-500 text-white text-xs font-extrabold"
              >
                Confirmar
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-10 px-3 rounded-xl bg-white/10 text-white text-xs font-bold"
              >
                Cancelar
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const ToggleRow: React.FC<{
  label: string;
  value: boolean;
  onChange: (next: boolean) => void;
}> = ({ label, value, onChange }) => (
  <div className="px-4 py-3.5 flex items-center justify-between gap-3">
    <span className="font-bold text-sm">{label}</span>
    <button
      type="button"
      role="switch"
      aria-checked={value}
      onClick={() => onChange(!value)}
      className={`w-14 h-8 rounded-full p-1 transition-colors ${
        value ? 'bg-emerald-400' : 'bg-white/15'
      }`}
    >
      <div
        className={`w-6 h-6 rounded-full bg-white shadow transition-transform ${
          value ? 'translate-x-6' : 'translate-x-0'
        }`}
      />
    </button>
  </div>
);

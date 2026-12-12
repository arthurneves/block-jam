import React, { useEffect, useState } from 'react';
import { Download, Share2, Smartphone } from 'lucide-react';
import { PT_BR } from '../i18n/pt-BR';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export const PWAInstallCard: React.FC = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    const standalone =
      window.matchMedia?.('(display-mode: standalone)').matches ||
      (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) {
      setInstalled(true);
      return;
    }

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferredPrompt(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);

  if (installed) return null;

  const isIos =
    typeof navigator !== 'undefined' &&
    (/iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

  return (
    <div className="rounded-3xl bg-white/6 border border-white/12 p-4 space-y-2.5">
      <div className="flex items-center gap-2 text-sm font-black text-white">
        <Smartphone className="w-4 h-4 text-emerald-300" />
        <span>{PT_BR.pwa.installTitle}</span>
      </div>
      <p className="text-xs text-white/70">{PT_BR.pwa.installDesc}</p>

      {deferredPrompt ? (
        <button
          type="button"
          onClick={async () => {
            await deferredPrompt.prompt();
            const choice = await deferredPrompt.userChoice;
            if (choice.outcome === 'accepted') setInstalled(true);
            setDeferredPrompt(null);
          }}
          className="w-full min-h-11 rounded-2xl bg-emerald-400 text-[#1b1426] font-black text-sm flex items-center justify-center gap-2 active:scale-95 transition-transform"
        >
          <Download className="w-4 h-4" />
          <span>{PT_BR.pwa.installBtn}</span>
        </button>
      ) : (
        <div className="rounded-2xl bg-black/25 border border-white/10 px-3 py-2.5 text-xs text-amber-200/90 flex items-center gap-2">
          <Share2 className="w-4 h-4 shrink-0 text-amber-300" />
          <span>{isIos ? PT_BR.pwa.iosSteps : PT_BR.pwa.iosSteps}</span>
        </div>
      )}
    </div>
  );
};

import React from 'react';
import { Download, PlusSquare, Share, Smartphone, X } from 'lucide-react';

interface PWAInstallButtonProps {
  isInstallable: boolean;
  isInstalled: boolean;
  isIOS: boolean;
  onInstall: () => void;
  onOpenIOSGuide: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  isInstallable,
  isInstalled,
  isIOS,
  onInstall,
  onOpenIOSGuide,
}) => {
  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={onInstall}
        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Download className="w-3.5 h-3.5" />
        <span>Uygulamayı Yükle</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <button
        type="button"
        onClick={onOpenIOSGuide}
        className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-slate-900 border border-amber-500/40 text-amber-300 hover:text-amber-200 hover:border-amber-400 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
      >
        <Share className="w-3.5 h-3.5" />
        <span>Ana Ekrana Ekle</span>
      </button>
    );
  }

  return null;
};

interface PWALaunchModalsProps {
  isInstalled: boolean;
  isInstallable: boolean;
  isIOS: boolean;
  isIOSSafari: boolean;
  showIOSGuide: boolean;
  showAndroidPrompt: boolean;
  onInstall: () => void;
  onDismissIOSGuide: () => void;
  onDismissAndroidPrompt: () => void;
}

export const PWALaunchModals: React.FC<PWALaunchModalsProps> = ({
  isInstalled,
  isInstallable,
  isIOS,
  isIOSSafari,
  showIOSGuide,
  showAndroidPrompt,
  onInstall,
  onDismissIOSGuide,
  onDismissAndroidPrompt,
}) => {
  if (isInstalled) return null;

  // Automatic Android Install Prompt on Launch (when browser requires user gesture)
  if (showAndroidPrompt && isInstallable) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/85 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="android-pwa-title"
      >
        <div className="w-full max-w-sm rounded-xl bg-slate-900 border border-amber-500/40 p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-3">
              <img
                src="/pwa-192x192.png"
                alt="Tuğla Kıran 3D Simgesi"
                className="w-11 h-11 rounded-xl border border-slate-700 shrink-0"
              />
              <div>
                <h3
                  id="android-pwa-title"
                  className="font-[family-name:var(--font-display)] text-base font-bold text-white"
                >
                  Tuğla Kıran 3D’yi Yükle
                </h3>
                <p className="text-xs text-slate-400">
                  Tam ekran ve çevrimdışı oynanış
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissAndroidPrompt}
              aria-label="Kapat"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-slate-300 leading-relaxed mb-4">
            Oyunu Android cihazınızın ana ekranına kurarak internet olmadan da hızlı ve tam ekran açabilirsiniz.
          </p>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onInstall}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>Hemen Yükle</span>
            </button>
            <button
              type="button"
              onClick={onDismissAndroidPrompt}
              className="px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              Şimdi Değil
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Automatic iPhone / iPad Installation Instructions on Launch
  if (isIOS && showIOSGuide) {
    return (
      <div
        className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/85 p-4"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ios-pwa-title"
      >
        <div className="w-full max-w-sm rounded-xl bg-slate-900 border border-slate-700 p-5 shadow-2xl">
          <div className="flex items-start justify-between gap-3 mb-3">
            <div className="flex items-center gap-3">
              <img
                src="/apple-touch-icon.png"
                alt="Tuğla Kıran 3D Simgesi"
                className="w-11 h-11 rounded-xl border border-slate-700 shrink-0"
              />
              <div>
                <h3
                  id="ios-pwa-title"
                  className="font-[family-name:var(--font-display)] text-base font-bold text-white"
                >
                  iPhone’a Uygulama Olarak Ekle
                </h3>
                <p className="text-xs text-slate-400">
                  Tam ekran & çevrimdışı kurulum
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onDismissIOSGuide}
              aria-label="Kapat"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {!isIOSSafari && (
            <div className="mb-3 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 flex items-center gap-2">
              <Smartphone className="w-4 h-4 shrink-0 text-amber-400" />
              <span>
                Ana ekrana eklemek için bu sayfayı <strong>Safari</strong> tarayıcısında açın.
              </span>
            </div>
          )}

          <ol className="space-y-2.5 text-xs text-slate-200 bg-slate-950/80 border border-slate-800 rounded-lg p-3.5 mb-4">
            <li className="flex items-start gap-2.5">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-slate-800 text-amber-400 font-mono font-bold shrink-0">
                1
              </span>
              <span className="leading-relaxed">
                Safari alt çubuğundaki{' '}
                <span className="inline-flex items-center gap-1 font-semibold text-white">
                  <Share className="w-3.5 h-3.5 text-sky-400" /> Paylaş
                </span>{' '}
                simgesine dokunun.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-slate-800 text-amber-400 font-mono font-bold shrink-0">
                2
              </span>
              <span className="leading-relaxed">
                Açılan menüde aşağı kaydırıp{' '}
                <span className="inline-flex items-center gap-1 font-semibold text-white">
                  <PlusSquare className="w-3.5 h-3.5 text-emerald-400" /> Ana Ekrana Ekle
                </span>{' '}
                seçeneğine dokunun.
              </span>
            </li>
            <li className="flex items-start gap-2.5">
              <span className="inline-flex items-center justify-center w-5 h-5 rounded-md bg-slate-800 text-amber-400 font-mono font-bold shrink-0">
                3
              </span>
              <span className="leading-relaxed">
                Sağ üstteki <strong className="text-white">Ekle</strong> butonuna basarak oyunu ana ekranınıza kurun.
              </span>
            </li>
          </ol>

          <button
            type="button"
            onClick={onDismissIOSGuide}
            className="w-full py-2.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-semibold transition-colors cursor-pointer"
          >
            Anladım, Oyuna Geç
          </button>
        </div>
      </div>
    );
  }

  return null;
};

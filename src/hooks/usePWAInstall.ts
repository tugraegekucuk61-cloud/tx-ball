import { useCallback, useEffect, useRef, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const IOS_LAUNCH_DISMISSED_KEY = 'tugla_kiran_ios_guide_dismissed';
const ANDROID_LAUNCH_DISMISSED_KEY = 'tugla_kiran_android_prompt_dismissed';

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(false);
  const [isIOS, setIsIOS] = useState<boolean>(false);
  const [isIOSSafari, setIsIOSSafari] = useState<boolean>(false);
  const [isAndroid, setIsAndroid] = useState<boolean>(false);
  const [showIOSGuide, setShowIOSGuide] = useState<boolean>(false);
  const [showAndroidPrompt, setShowAndroidPrompt] = useState<boolean>(false);

  const autoAttemptedRef = useRef<boolean>(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandalone);

    const ua = window.navigator.userAgent.toLowerCase();
    const isIPadOS =
      window.navigator.platform === 'MacIntel' &&
      window.navigator.maxTouchPoints > 1;
    const iosDevice = /iphone|ipad|ipod/.test(ua) || isIPadOS;
    const androidDevice = /android/.test(ua);
    const safariOnIos =
      iosDevice && /safari/.test(ua) && !/crios|fxios|edgios|opios/.test(ua);

    setIsIOS(iosDevice);
    setIsIOSSafari(safariOnIos);
    setIsAndroid(androidDevice);

    // On iPhone / iPad, automatically show installation instructions on launch
    if (iosDevice && !isStandalone) {
      let dismissed = false;
      try {
        dismissed = sessionStorage.getItem(IOS_LAUNCH_DISMISSED_KEY) === '1';
      } catch {
        dismissed = false;
      }
      if (!dismissed) {
        setShowIOSGuide(true);
      }
    }

    const handleBeforeInstallPrompt = async (e: Event) => {
      e.preventDefault();
      const promptEvent = e as BeforeInstallPromptEvent;
      setDeferredPrompt(promptEvent);

      if (isStandalone) return;

      let androidDismissed = false;
      try {
        androidDismissed =
          sessionStorage.getItem(ANDROID_LAUNCH_DISMISSED_KEY) === '1';
      } catch {
        androidDismissed = false;
      }

      // On Android launch, try native auto-prompt first; if browser requires user gesture,
      // automatically open the in-app Android install prompt card.
      if (androidDevice && !autoAttemptedRef.current && !androidDismissed) {
        autoAttemptedRef.current = true;
        try {
          await promptEvent.prompt();
          const { outcome } = await promptEvent.userChoice;
          if (outcome === 'accepted') {
            setIsInstalled(true);
            setDeferredPrompt(null);
            setShowAndroidPrompt(false);
            return;
          }
          setDeferredPrompt(null);
          return;
        } catch {
          // Chromium requires a user gesture for prompt(): show launch prompt card automatically
          setShowAndroidPrompt(true);
        }
      } else if (!androidDismissed && androidDevice) {
        setShowAndroidPrompt(true);
      }
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowAndroidPrompt(false);
      setShowIOSGuide(false);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = useCallback(async () => {
    if (!deferredPrompt) return false;
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setDeferredPrompt(null);
        setShowAndroidPrompt(false);
        return true;
      }
    } catch {
      return false;
    }
    setDeferredPrompt(null);
    setShowAndroidPrompt(false);
    return false;
  }, [deferredPrompt]);

  const dismissIOSGuide = useCallback(() => {
    setShowIOSGuide(false);
    try {
      sessionStorage.setItem(IOS_LAUNCH_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  const dismissAndroidPrompt = useCallback(() => {
    setShowAndroidPrompt(false);
    try {
      sessionStorage.setItem(ANDROID_LAUNCH_DISMISSED_KEY, '1');
    } catch {
      // Ignore storage errors
    }
  }, []);

  return {
    isInstallable: !!deferredPrompt,
    isInstalled,
    isIOS,
    isIOSSafari,
    isAndroid,
    showIOSGuide,
    setShowIOSGuide,
    dismissIOSGuide,
    showAndroidPrompt,
    setShowAndroidPrompt,
    dismissAndroidPrompt,
    install,
  };
}

import { useEffect, useState } from 'react';

export function useOfflineStatus() {
  const [online, setOnline] = useState(() => navigator.onLine);
  const [status, setStatus] = useState<'pending' | 'ready' | 'unavailable' | 'update'>('pending');
  useEffect(() => {
    const update = () => setOnline(navigator.onLine);
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  useEffect(() => {
    if (import.meta.env.DEV || !('serviceWorker' in navigator)) {
      setStatus('unavailable');
      return;
    }
    const workers = navigator.serviceWorker;
    let mounted = true;
    const sync = (registration: ServiceWorkerRegistration) => {
      if (!mounted) return;
      if (registration.waiting && workers.controller) setStatus('update');
      else if (registration.active) setStatus('ready');
    };
    void workers.register(new URL('./sw.js', document.baseURI)).then(registration => {
      sync(registration);
      const watch = () => {
        const worker = registration.installing;
        worker?.addEventListener('statechange', () => sync(registration));
      };
      registration.addEventListener('updatefound', watch);
      watch();
      void workers.ready.then(sync);
    }).catch(() => { if (mounted) setStatus('unavailable'); });
    return () => { mounted = false; };
  }, []);
  return { online, status };
}

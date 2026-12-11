import { useEffect, useState, type RefObject } from 'react';

export type Collection = 'all' | 'recent' | 'favorites' | 'trash' | 'folder' | 'templates';
export type Route =
  | { view: 'dashboard'; collection: Collection; folderId?: string }
  | { view: 'document'; id: string }
  | { view: 'settings' };

function readRoute(): Route {
  const [, view, key, folderId] = location.hash.split('/');
  if (view === 'settings') return { view: 'settings' };
  if (view === 'document' && key) return { view: 'document', id: key };
  if (view === 'library') {
    if (key === 'folder' && folderId) return { view: 'dashboard', collection: 'folder', folderId };
    if (key === 'recent' || key === 'favorites' || key === 'trash' || key === 'templates') return { view: 'dashboard', collection: key };
  }
  return { view: 'dashboard', collection: 'all' };
}

export function useRoute(allowLeave?: RefObject<(() => boolean) | null>) {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    let activeHash = location.hash;
    const update = () => {
      if (allowLeave?.current && !allowLeave.current()) {
        history.replaceState(null, '', activeHash || location.pathname + location.search);
        return;
      }
      activeHash = location.hash;
      setRoute(readRoute());
    };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, [allowLeave]);
  return route;
}

export const library = (collection: Collection = 'all', folderId?: string) =>
  collection === 'all' ? '#/library' : '#/library/' + collection + (folderId ? '/' + folderId : '');

export const documentLink = (id: string) => '#/document/' + id;
export const settingsLink = '#/settings';

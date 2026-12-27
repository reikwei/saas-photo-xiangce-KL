import { createContext, useContext } from 'react';
import type { SiteDict, SiteLang } from './content';

export interface SiteContextValue {
  lang: SiteLang;
  setLang: (lang: SiteLang) => void;
  t: SiteDict;
}

export const SiteContext = createContext<SiteContextValue | null>(null);

export function useSite(): SiteContextValue {
  const ctx = useContext(SiteContext);
  if (!ctx) throw new Error('useSite must be used within SiteApp');
  return ctx;
}

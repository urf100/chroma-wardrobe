import { createContext, useContext, useEffect, useMemo, type ReactNode } from 'react';
import { getSeason } from '@/content';
import type { Season } from '@/content/schemas';
import { DEFAULT_PROFILE, type Profile } from '@/data/db';
import { useProfile } from '@/data/store';
import { resultFromProfile } from '@/domain/typing/fromProfile';
import type { TypingResult } from '@/domain/typing/scoring';
import { applyAccent } from './theme';

interface AppState {
  ready: boolean;
  profile: Profile;
  season: Season | undefined;
  result: TypingResult | null;
}

const Ctx = createContext<AppState>({ ready: false, profile: DEFAULT_PROFILE, season: undefined, result: null });

export function AppProvider({ children }: { children: ReactNode }) {
  const p = useProfile();
  const profile = p ?? DEFAULT_PROFILE;
  const season = getSeason(profile.seasonId);
  const result = useMemo(() => resultFromProfile(profile), [profile.answers, profile.selfie]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { applyAccent(season); }, [season]);
  return <Ctx.Provider value={{ ready: p !== undefined, profile, season, result }}>{children}</Ctx.Provider>;
}

export const useApp = () => useContext(Ctx);

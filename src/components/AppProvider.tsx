"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { store, type AuthUser, type Store } from "@/lib/store";
import type { Profile } from "@/lib/types";

interface Ctx {
  db: Store;
  user: AuthUser | null;
  profile: Profile | null;
  ready: boolean;
  refresh: () => Promise<void>;
  setUser: (u: AuthUser | null) => void;
}

const AppCtx = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [db] = useState<Store>(() => store());
  const [user, setUser] = useState<AuthUser | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [ready, setReady] = useState(false);

  const refresh = useCallback(async () => {
    const u = await db.getUser();
    setUser(u);
    setProfile(u ? await db.get<Profile>("profiles", u.id) : null);
    setReady(true);
  }, [db]);

  useEffect(() => {
    refresh().catch(() => setReady(true));
  }, [refresh]);

  return <AppCtx.Provider value={{ db, user, profile, ready, refresh, setUser }}>{children}</AppCtx.Provider>;
}

export function useApp(): Ctx {
  const c = useContext(AppCtx);
  if (!c) throw new Error("useApp outside AppProvider");
  return c;
}

/** Profile is guaranteed inside the (app) route group, which redirects until it exists. */
export function useProfile(): Profile & { userId: string } {
  const { profile, user } = useApp();
  return { ...(profile as Profile), userId: user!.id };
}

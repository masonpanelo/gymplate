import { localStore } from "./local";
import { supabaseStore } from "./supabase";
import type { Store } from "./types";

export type { Store, Table, Query, AuthUser } from "./types";

let instance: Store | null = null;

/** Supabase when NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY are set; otherwise the in-browser demo store. */
export function store(): Store {
  if (instance) return instance;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  instance = url && key ? supabaseStore(url, key) : localStore();
  return instance;
}

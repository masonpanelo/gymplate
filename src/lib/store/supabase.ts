import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AuthUser, Query, Store, Table } from "./types";

const BUCKET = "progress-photos";

function apply<Q>(query: Q, q?: Query): Q {
  // The Supabase builder is fluent; typed loosely here so one helper serves every table.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  let b = query as any;
  if (!q) return b;
  if (q.eq) for (const [k, v] of Object.entries(q.eq)) b = v === null ? b.is(k, null) : b.eq(k, v);
  if (q.gte) b = b.gte(q.gte[0], q.gte[1]);
  if (q.lte) b = b.lte(q.lte[0], q.lte[1]);
  if (q.ilike) b = b.ilike(q.ilike[0], `%${q.ilike[1]}%`);
  if (q.in) b = b.in(q.in[0], q.in[1]);
  if (q.order) b = b.order(q.order[0], { ascending: q.order[1] === "asc" });
  if (q.limit) b = b.limit(q.limit);
  return b;
}

function fail(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export function supabaseStore(url: string, key: string): Store {
  const sb: SupabaseClient = createClient(url, key);
  const toUser = (u: { id: string; email?: string } | null): AuthUser | null => (u ? { id: u.id, email: u.email ?? "" } : null);

  return {
    mode: "supabase",
    async getUser() {
      const { data } = await sb.auth.getSession();
      return toUser(data.session?.user ?? null);
    },
    async signUp(email, password) {
      const { data, error } = await sb.auth.signUp({ email, password });
      fail(error);
      return { user: toUser(data.session?.user ?? null), needsConfirm: !data.session };
    },
    async signIn(email, password) {
      const { data, error } = await sb.auth.signInWithPassword({ email, password });
      fail(error);
      return toUser(data.user)!;
    },
    async signOut() {
      await sb.auth.signOut();
    },
    async list<T>(table: Table, q?: Query) {
      const { data, error } = await apply(sb.from(table).select("*"), q);
      fail(error);
      return (data ?? []) as T[];
    },
    async get<T>(table: Table, id: string) {
      const { data, error } = await sb.from(table).select("*").eq("id", id).maybeSingle();
      fail(error);
      return (data as T) ?? null;
    },
    async insert<T>(table: Table, row: Partial<T>) {
      const { data, error } = await sb.from(table).insert(row as never).select().single();
      fail(error);
      return data as T;
    },
    async insertMany<T>(table: Table, rows: Partial<T>[]) {
      const out: T[] = [];
      for (let i = 0; i < rows.length; i += 500) {
        const { data, error } = await sb.from(table).insert(rows.slice(i, i + 500) as never).select();
        fail(error);
        out.push(...((data ?? []) as T[]));
      }
      return out;
    },
    async update<T>(table: Table, id: string, patch: Partial<T>) {
      const { data, error } = await sb.from(table).update(patch as never).eq("id", id).select().single();
      fail(error);
      return data as T;
    },
    async upsert<T>(table: Table, row: Partial<T>) {
      const { data, error } = await sb.from(table).upsert(row as never).select().single();
      fail(error);
      return data as T;
    },
    async remove(table, id) {
      const { error } = await sb.from(table).delete().eq("id", id);
      fail(error);
    },
    async removeWhere(table, eq) {
      let b = sb.from(table).delete();
      for (const [k, v] of Object.entries(eq)) b = b.eq(k, v);
      const { error } = await b;
      fail(error);
    },
    async uploadPhoto(file, userId) {
      const path = `${userId}/${crypto.randomUUID()}.jpg`;
      const { error } = await sb.storage.from(BUCKET).upload(path, file, { contentType: "image/jpeg" });
      fail(error);
      return path;
    },
    async photoUrl(path) {
      const { data, error } = await sb.storage.from(BUCKET).createSignedUrl(path, 3600);
      fail(error);
      return data!.signedUrl;
    },
    async deletePhoto(path) {
      await sb.storage.from(BUCKET).remove([path]);
    },
  };
}

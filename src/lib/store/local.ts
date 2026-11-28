import type { AuthUser, Query, Store, Table } from "./types";

/**
 * Demo backend: same interface as Supabase, stored in this browser's localStorage.
 * Used automatically when no Supabase keys are configured, so the app can be tried and tested without a database.
 */
const PREFIX = "gymplate:";

type Row = Record<string, unknown> & { id: string };

function read(table: string): Row[] {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + table) ?? "[]");
  } catch {
    return [];
  }
}

function write(table: string, rows: Row[]) {
  try {
    localStorage.setItem(PREFIX + table, JSON.stringify(rows));
  } catch {
    throw new Error("This browser's storage is full. Delete some photos or use the Supabase version.");
  }
}

function matches(r: Row, q?: Query): boolean {
  if (!q) return true;
  if (q.eq) for (const [k, v] of Object.entries(q.eq)) if ((r[k] ?? null) !== v) return false;
  if (q.gte && !((r[q.gte[0]] as string | number) >= q.gte[1])) return false;
  if (q.lte && !((r[q.lte[0]] as string | number) <= q.lte[1])) return false;
  if (q.ilike && !String(r[q.ilike[0]] ?? "").toLowerCase().includes(q.ilike[1].toLowerCase())) return false;
  if (q.in && !q.in[1].includes(r[q.in[0]] as string | number)) return false;
  return true;
}

function session(): AuthUser | null {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + "session") ?? "null");
  } catch {
    return null;
  }
}

export function localStore(): Store {
  const uid = () => session()?.id;
  const withUser = (table: Table, row: Record<string, unknown>): Row => {
    const r = { ...row } as Row;
    if (!r.id) r.id = crypto.randomUUID();
    if (table !== "profiles" && !r.user_id) r.user_id = uid();
    return r;
  };

  const store: Store = {
    mode: "demo",
    async getUser() {
      return session();
    },
    async signUp(email) {
      const users: AuthUser[] = JSON.parse(localStorage.getItem(PREFIX + "users") ?? "[]");
      if (users.some((u) => u.email === email)) throw new Error("An account with this email already exists. Log in instead.");
      const user = { id: crypto.randomUUID(), email };
      localStorage.setItem(PREFIX + "users", JSON.stringify([...users, user]));
      localStorage.setItem(PREFIX + "session", JSON.stringify(user));
      return { user, needsConfirm: false };
    },
    async signIn(email) {
      const users: AuthUser[] = JSON.parse(localStorage.getItem(PREFIX + "users") ?? "[]");
      const user = users.find((u) => u.email === email);
      if (!user) throw new Error("No demo account with that email. Sign up first.");
      localStorage.setItem(PREFIX + "session", JSON.stringify(user));
      return user;
    },
    async signOut() {
      localStorage.removeItem(PREFIX + "session");
    },
    async list<T>(table: Table, q?: Query) {
      const me = uid();
      let rows = read(table).filter((r) => (table === "profiles" ? r.id === me : r.user_id === me) && matches(r, q));
      if (q?.order) {
        const [k, dir] = q.order;
        rows.sort((a, b) => {
          const x = a[k] as string | number;
          const y = b[k] as string | number;
          return (x < y ? -1 : x > y ? 1 : 0) * (dir === "asc" ? 1 : -1);
        });
      }
      if (q?.limit) rows = rows.slice(0, q.limit);
      return rows as unknown as T[];
    },
    async get<T>(table: Table, id: string) {
      return ((await store.list<Row>(table)).find((r) => r.id === id) as T) ?? null;
    },
    async insert<T>(table: Table, row: Partial<T>) {
      const r = withUser(table, row as Record<string, unknown>);
      write(table, [...read(table), r]);
      return r as unknown as T;
    },
    async insertMany<T>(table: Table, rows: Partial<T>[]) {
      const rs = rows.map((r) => withUser(table, r as Record<string, unknown>));
      write(table, [...read(table), ...rs]);
      return rs as unknown as T[];
    },
    async update<T>(table: Table, id: string, patch: Partial<T>) {
      const rows = read(table);
      const i = rows.findIndex((r) => r.id === id);
      if (i < 0) throw new Error("Not found");
      rows[i] = { ...rows[i], ...(patch as Record<string, unknown>), id };
      write(table, rows);
      return rows[i] as unknown as T;
    },
    async upsert<T>(table: Table, row: Partial<T>) {
      const r = withUser(table, row as Record<string, unknown>);
      const rows = read(table);
      const i = rows.findIndex((x) => x.id === r.id);
      if (i >= 0) rows[i] = { ...rows[i], ...r };
      else rows.push(r);
      write(table, rows);
      return r as unknown as T;
    },
    async remove(table, id) {
      write(
        table,
        read(table).filter((r) => r.id !== id),
      );
      if (table === "workouts") write("lift_sets", read("lift_sets").filter((r) => r.workout_id !== id));
    },
    async removeWhere(table, eq) {
      const me = uid();
      write(
        table,
        read(table).filter((r) => !(r.user_id === me && Object.entries(eq).every(([k, v]) => r[k] === v))),
      );
    },
    async uploadPhoto(file) {
      const dataUrl = await new Promise<string>((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res(fr.result as string);
        fr.onerror = () => rej(fr.error);
        fr.readAsDataURL(file);
      });
      const key = `photo:${crypto.randomUUID()}`;
      try {
        localStorage.setItem(PREFIX + key, dataUrl);
      } catch {
        throw new Error("Demo mode stores photos in this browser, and it's full. Delete a photo first.");
      }
      return key;
    },
    async photoUrl(path) {
      return localStorage.getItem(PREFIX + path) ?? "";
    },
    async deletePhoto(path) {
      localStorage.removeItem(PREFIX + path);
    },
  };
  return store;
}

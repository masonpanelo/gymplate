export type Table =
  | "profiles"
  | "phases"
  | "foods"
  | "food_logs"
  | "supplements"
  | "supplement_logs"
  | "workouts"
  | "lift_sets"
  | "weigh_ins"
  | "photos";

export interface Query {
  eq?: Record<string, string | number | null>;
  gte?: [string, string | number];
  lte?: [string, string | number];
  ilike?: [string, string];
  in?: [string, (string | number)[]];
  order?: [string, "asc" | "desc"];
  limit?: number;
}

export interface AuthUser {
  id: string;
  email: string;
}

export interface Store {
  mode: "supabase" | "demo";
  getUser(): Promise<AuthUser | null>;
  signUp(email: string, password: string): Promise<{ user: AuthUser | null; needsConfirm: boolean }>;
  signIn(email: string, password: string): Promise<AuthUser>;
  signOut(): Promise<void>;

  list<T>(table: Table, q?: Query): Promise<T[]>;
  get<T>(table: Table, id: string): Promise<T | null>;
  insert<T>(table: Table, row: Partial<T>): Promise<T>;
  insertMany<T>(table: Table, rows: Partial<T>[]): Promise<T[]>;
  update<T>(table: Table, id: string, patch: Partial<T>): Promise<T>;
  upsert<T>(table: Table, row: Partial<T>): Promise<T>;
  remove(table: Table, id: string): Promise<void>;
  removeWhere(table: Table, eq: Record<string, string | number>): Promise<void>;

  uploadPhoto(file: Blob, userId: string): Promise<string>;
  photoUrl(path: string): Promise<string>;
  deletePhoto(path: string): Promise<void>;
}

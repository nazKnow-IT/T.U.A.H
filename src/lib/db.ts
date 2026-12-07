import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { promises as fs } from "fs";
import path from "path";
import { randomUUID } from "crypto";

/**
 * Small table API with two backends:
 * - Supabase, when SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY are set
 * - a local JSON file in .data/db.json, for development without accounts
 */

export type TableName =
  | "families"
  | "members"
  | "chores"
  | "pantry_items"
  | "shopping_list"
  | "events"
  | "appliances"
  | "reminders"
  | "messages"
  | "ilmu_usage"
  | "purchases"
  | "announcements";

const TABLES: TableName[] = [
  "families", "members", "chores", "pantry_items", "shopping_list",
  "events", "appliances", "reminders", "messages", "ilmu_usage", "purchases", "announcements",
];

type Row = { id: string };
type Filter = Record<string, string | number | boolean | null>;

export interface Table<T extends Row> {
  list(filter?: Filter, orderBy?: keyof T & string): Promise<T[]>;
  get(id: string): Promise<T | null>;
  findOne(filter: Filter): Promise<T | null>;
  insert(row: Partial<T>): Promise<T>;
  update(id: string, patch: Partial<T>): Promise<T>;
  remove(id: string): Promise<void>;
  /** Delete every row matching the filter. An empty filter is refused. */
  removeWhere(filter: Filter): Promise<void>;
}

// ---------- Supabase backend ----------
let supabase: SupabaseClient | null = null;
function sb(): SupabaseClient {
  // SUPABASE_SCHEMA lets TUAH live in its own schema ("tuah") inside a shared project.
  supabase ??= createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
    auth: { persistSession: false },
    db: { schema: process.env.SUPABASE_SCHEMA || "public" },
  }) as unknown as SupabaseClient;
  return supabase;
}

function supabaseTable<T extends Row>(name: TableName): Table<T> {
  return {
    async list(filter = {}, orderBy) {
      let q = sb().from(name).select("*").match(filter);
      if (orderBy) q = q.order(orderBy, { ascending: true });
      const { data, error } = await q;
      if (error) throw error;
      return (data ?? []) as T[];
    },
    async get(id) {
      const { data, error } = await sb().from(name).select("*").eq("id", id).maybeSingle();
      if (error) throw error;
      return (data as T) ?? null;
    },
    async findOne(filter) {
      const { data, error } = await sb().from(name).select("*").match(filter).limit(1);
      if (error) throw error;
      return ((data ?? [])[0] as T) ?? null;
    },
    async insert(row) {
      const { data, error } = await sb().from(name).insert(row as Record<string, unknown>).select("*").single();
      if (error) throw error;
      return data as T;
    },
    async update(id, patch) {
      const { data, error } = await sb().from(name).update(patch as Record<string, unknown>).eq("id", id).select("*").single();
      if (error) throw error;
      return data as T;
    },
    async remove(id) {
      const { error } = await sb().from(name).delete().eq("id", id);
      if (error) throw error;
    },
    async removeWhere(filter) {
      if (!Object.keys(filter).length) throw new Error("removeWhere needs a filter");
      const { error } = await sb().from(name).delete().match(filter);
      if (error) throw error;
    },
  };
}

// ---------- Local JSON backend ----------
// On Vercel the project folder is read-only, so without Supabase the data lives in /tmp
// and resets when the server restarts. Set SUPABASE_* to keep data for real.
const DATA_FILE = process.env.VERCEL
  ? path.join("/tmp", "tuah-db.json")
  : path.join(process.cwd(), ".data", "db.json");
type Db = Record<TableName, Row[]>;
const emptyDb = () => Object.fromEntries(TABLES.map((t) => [t, []])) as unknown as Db;
let writeChain: Promise<unknown> = Promise.resolve();

async function readDb(): Promise<Db> {
  try {
    return { ...emptyDb(), ...(JSON.parse(await fs.readFile(DATA_FILE, "utf8")) as Partial<Db>) };
  } catch {
    return emptyDb();
  }
}

async function mutate<R>(fn: (db: Db) => R): Promise<R> {
  const run = writeChain.then(async () => {
    const db = await readDb();
    const result = fn(db);
    await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
    await fs.writeFile(DATA_FILE, JSON.stringify(db, null, 2));
    return result;
  });
  writeChain = run.catch(() => undefined);
  return run;
}

const matches = (row: Row, filter: Filter) =>
  Object.entries(filter).every(([k, v]) => (row as Record<string, unknown>)[k] === v);

function fileTable<T extends Row>(name: TableName): Table<T> {
  return {
    async list(filter = {}, orderBy) {
      await writeChain;
      const rows = (await readDb())[name].filter((r) => matches(r, filter)) as T[];
      if (orderBy) rows.sort((a, b) => String(a[orderBy] ?? "").localeCompare(String(b[orderBy] ?? "")));
      return rows;
    },
    async get(id) {
      await writeChain;
      return ((await readDb())[name].find((r) => r.id === id) as T) ?? null;
    },
    async findOne(filter) {
      await writeChain;
      return ((await readDb())[name].find((r) => matches(r, filter)) as T) ?? null;
    },
    insert(row) {
      return mutate((db) => {
        const full = { id: randomUUID(), created_at: new Date().toISOString(), ...row } as unknown as T;
        db[name].push(full);
        return full;
      });
    },
    update(id, patch) {
      return mutate((db) => {
        const i = db[name].findIndex((r) => r.id === id);
        if (i < 0) throw new Error(`${name} ${id} not found`);
        db[name][i] = { ...db[name][i], ...patch };
        return db[name][i] as T;
      });
    },
    async remove(id) {
      await mutate((db) => {
        db[name] = db[name].filter((r) => r.id !== id);
      });
    },
    async removeWhere(filter) {
      if (!Object.keys(filter).length) throw new Error("removeWhere needs a filter");
      await mutate((db) => {
        db[name] = db[name].filter((r) => !matches(r, filter));
      });
    },
  };
}

export const usingSupabase = Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);

export function table<T extends Row>(name: TableName): Table<T> {
  return usingSupabase ? supabaseTable<T>(name) : fileTable<T>(name);
}

/**
 * Firebase in the browser: sign-in, and nothing else.
 *
 * The browser never talks to Firestore. Books are read and written through this
 * site's own `/api/db`, which checks the signed-in person's ID token and applies
 * the accounting rules on the server; `firestore.rules` refuses every client.
 *
 * `cloud` keeps the small `from().select().eq()` / `rpc()` surface the services
 * were written against, and turns each call into one operation on that endpoint.
 */

import { initializeApp } from 'firebase/app';
import {
  browserLocalPersistence, connectAuthEmulator, indexedDBLocalPersistence, initializeAuth,
} from 'firebase/auth';
import type { Auth } from 'firebase/auth';
import { authEmulatorUrl, firebaseConfig } from './firebaseConfig';

/**
 * The popup machinery is passed at sign-in rather than here, so a visitor who
 * only reads the public pages never loads Google's sign-in frame.
 */
export const auth: Auth = initializeAuth(initializeApp(firebaseConfig), {
  persistence: [indexedDBLocalPersistence, browserLocalPersistence],
});
// @ts-ignore - import.meta is available in Vite environment
if (import.meta.env?.DEV && authEmulatorUrl) {
  connectAuthEmulator(auth, authEmulatorUrl, { disableWarnings: true });
}

/* -------------------------------------------------------------------------- */
/* The books API                                                              */
/* -------------------------------------------------------------------------- */

export type Row = Record<string, any>;
export interface CloudError { message: string; code: string }
export type CloudResult<T> = { data: T; error: null } | { data: null; error: CloudError };

interface Operation {
  kind: 'select' | 'insert' | 'update' | 'rpc';
  [key: string]: unknown;
}
interface Answer {
  data?: unknown;
  error?: CloudError;
  /** Present when more rows remain; the place to continue from. */
  next?: string;
}

const failure = (message: string, code = 'UNAVAILABLE'): CloudError => ({ message, code });
const OFFLINE = 'Could not reach the server. Check your connection and try again.';
const RETRY_MS = 600;
/** Longer than any good answer takes; after it the person is told, not left waiting. */
const TIMEOUT_MS = 25_000;
const FAULT = 'The books could not be reached. Please try again.';

/** Asking for these twice changes nothing. A sale sent twice could be two sales. */
const repeatable = (op: Operation): boolean => op.kind === 'select' || (op.kind === 'rpc' && op.name === 'claim_profile');

/** One short failure on the way to the server should not reach the person. */
async function send(ops: Operation[]): Promise<Answer[]> {
  const answers = await sendOnce(ops);
  if (!ops.every(repeatable) || !answers.some((answer) => answer.error?.code === 'UNAVAILABLE')) return answers;
  await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
  return sendOnce(ops);
}

async function sendOnce(ops: Operation[], freshToken = false): Promise<Answer[]> {
  const all = (error: CloudError): Answer[] => ops.map(() => ({ error }));
  let response: Response;
  try {
    const token = await auth.currentUser?.getIdToken(freshToken);
    if (!token) return all(failure('Sign in to open your books.', '28000'));
    response = await fetch('/api/db', {
      method: 'POST',
      // Every answer is private to the person who asked for it.
      cache: 'no-store',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ops }),
    });
  } catch {
    return all(failure(OFFLINE));
  }
  // Refused before anything ran, so asking once more with a new token is safe.
  if (response.status === 401 && !freshToken) return sendOnce(ops, true);
  const body = await response.json().catch(() => null) as { results?: Answer[]; error?: string } | null;
  if (response.ok && body?.results?.length === ops.length) return body.results;
  return all(failure(body?.error ?? FAULT, response.status === 401 ? '28000' : 'UNAVAILABLE'));
}

/**
 * Reads asked for together travel together.
 *
 * Opening the books asks for eleven tables at once. Sent as one request they
 * check the person once, share the documents they have in common, and either all
 * arrive or fail as a whole: a ledger must never be shown half-loaded.
 */
interface WaitingRead { op: Operation; resolve: (result: CloudResult<Row[]>) => void }
let waiting: WaitingRead[] = [];

function read(op: Operation): Promise<CloudResult<Row[]>> {
  return new Promise((resolve) => {
    if (waiting.length === 0) setTimeout(() => { void flush(); }, 0);
    waiting.push({ op, resolve });
  });
}

async function flush(): Promise<void> {
  let batch = waiting.map((entry) => ({ ...entry, rows: [] as Row[] }));
  waiting = [];
  while (batch.length > 0) {
    const answers = await send(batch.map((entry) => entry.op));
    batch = batch.filter((entry, index) => {
      const answer = answers[index]!;
      if (answer.error) {
        entry.resolve({ data: null, error: answer.error });
        return false;
      }
      for (const row of answer.data as Row[]) entry.rows.push(row);
      if (answer.next === undefined) {
        entry.resolve({ data: entry.rows, error: null });
        return false;
      }
      entry.op = { ...entry.op, after: answer.next || null };
      return true;
    });
  }
}

async function write<T>(op: Operation): Promise<CloudResult<T>> {
  const answer = (await send([op]))[0]!;
  return answer.error
    ? { data: null, error: answer.error }
    : { data: (answer.data ?? null) as T, error: null };
}

const compare = (a: unknown, b: unknown): number => {
  if (a === b) return 0;
  if (a === null || a === undefined) return 1;
  if (b === null || b === undefined) return -1;
  return a < b ? -1 : 1;
};

type Scalar = string | number | boolean | null;

class Query<T> implements PromiseLike<CloudResult<T>> {
  private readonly table: string;
  private kind: 'select' | 'insert' | 'update' = 'select';
  private values: Row | null = null;
  private columns: string[] | null = null;
  private readonly filters: [string, string, Scalar][] = [];
  private readonly sorts: { column: string; ascending: boolean }[] = [];
  private maximum: number | null = null;
  private one = false;

  constructor(table: string) { this.table = table; }

  select(columns = '*'): this {
    this.columns = columns.trim() === '*' ? null : columns.split(',').map((name) => name.trim());
    return this;
  }
  insert(values: Row): this { this.kind = 'insert'; this.values = values; return this; }
  update(values: Row): this { this.kind = 'update'; this.values = values; return this; }

  private filter(column: string, operator: string, value: Scalar): this {
    this.filters.push([column, operator, value]);
    return this;
  }
  eq(column: string, value: Scalar): this { return this.filter(column, 'eq', value); }
  is(column: string, value: null): this { return this.filter(column, 'is', value); }
  gte(column: string, value: Scalar): this { return this.filter(column, 'gte', value); }
  lte(column: string, value: Scalar): this { return this.filter(column, 'lte', value); }
  order(column: string, options: { ascending?: boolean } = {}): this {
    this.sorts.push({ column, ascending: options.ascending !== false });
    return this;
  }
  limit(count: number): this { this.maximum = count; return this; }
  single(): Query<Row> { this.one = true; return this as unknown as Query<Row>; }

  private async run(): Promise<CloudResult<T>> {
    if (this.kind !== 'select') {
      const saved = await write<Row | null>({
        kind: this.kind, table: this.table, values: this.values, filters: this.filters,
      });
      if (saved.error) return saved;
      return this.finish(saved.data ? [saved.data] : []);
    }
    // Sort keys travel too, or a narrow select could not be put in order here.
    const columns = this.columns && [...new Set([...this.columns, ...this.sorts.map((s) => s.column)])];
    const result = await read({
      kind: 'select', table: this.table, columns, filters: this.filters, limit: this.maximum,
    });
    if (result.error) return result;
    // Same-day documents keep the order they were entered in.
    const last = this.sorts[this.sorts.length - 1];
    const sorts = last ? [...this.sorts, { column: 'created_at', ascending: last.ascending }] : [];
    const rows = [...result.data].sort((a, b) => {
      for (const { column, ascending } of sorts) {
        const order = compare(a[column], b[column]);
        if (order !== 0) return ascending ? order : -order;
      }
      return 0;
    });
    return this.finish(this.maximum === null ? rows : rows.slice(0, this.maximum));
  }

  private finish(rows: Row[]): CloudResult<T> {
    if (!this.one) return { data: rows as T, error: null };
    if (rows.length !== 1) return { data: null, error: failure('No matching record was found.', 'PGRST116') };
    return { data: rows[0] as T, error: null };
  }

  then<A = CloudResult<T>, B = never>(
    onDone?: ((value: CloudResult<T>) => A | PromiseLike<A>) | null,
    onFail?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): Promise<A | B> {
    return this.run().then(onDone, onFail);
  }
}

export const cloud = {
  from: (table: string): Query<Row[]> => new Query<Row[]>(table),
  rpc: (name: string, args: Record<string, unknown> = {}): Promise<CloudResult<any>> =>
    write<any>({ kind: 'rpc', name, args }),
};

/* -------------------------------------------------------------------------- */
/* Profile                                                                    */
/* -------------------------------------------------------------------------- */

/** Create the signed-in person's profile on their first visit. It starts locked. */
export async function claimProfile(): Promise<string | null> {
  const { data, error } = await cloud.rpc('claim_profile');
  if (error) throw new Error(error.message);
  return data as string | null;
}

/**
 * Fetch the signed-in user's profile (which carries the role used by route
 * guards and the admin panel). Returns null when there is no profile yet; a read
 * that failed throws the server's own sentence, so the person sees the reason.
 *
 * Scoped by id, never by "whatever row comes back": staff may read every
 * profile, so an unscoped read could hand another account's name, email and
 * role to the UI.
 */
export async function fetchMyProfile(
  userId: string,
): Promise<{ id: string; email: string; full_name: string; role: string; is_staff: boolean } | null> {
  if (!userId) return null;
  const { data, error } = await cloud
    .from('profiles')
    .select('id, email, full_name, role, is_staff')
    .eq('id', userId)
    .single();
  if (error?.code === 'PGRST116') return null;
  if (error) throw new Error(error.message);
  return data as { id: string; email: string; full_name: string; role: string; is_staff: boolean };
}

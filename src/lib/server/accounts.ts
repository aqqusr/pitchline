import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

export type SavedFact = { label: string; mm?: number; text?: string };

export type SavedEntry = {
  id: string;
  at: number;
  tool: string;
  title: string;
  facts: SavedFact[];
  note: string;
  params?: Record<string, unknown>;
};

type User = { username: string; salt: string; hash: string };
type Session = { tokenHash: string; username: string; expires: number };

type FileShape = {
  users: User[];
  sessions: Session[];
  history: Record<string, SavedEntry[]>;
};

// Vercel’s /var/task is read-only, so accounts live in data/ locally and in /tmp when that directory cannot be created.
const localFile = path.join(process.cwd(), "data", "accounts.json");
const tempFile = path.join(os.tmpdir(), "pitchline", "accounts.json");
const NAME = /^[A-Za-z0-9_]{3,24}$/;
let chosenFile: string | null = null;

async function storeFile() {
  if (chosenFile) return chosenFile;
  const order = process.env.VERCEL ? [tempFile] : [localFile, tempFile];
  for (const candidate of order) {
    try {
      await mkdir(path.dirname(candidate), { recursive: true });
      chosenFile = candidate;
      return candidate;
    } catch {
      chosenFile = null;
    }
  }
  throw new Error("Accounts cannot be saved on this server.");
}

let chain: Promise<unknown> = Promise.resolve();

function locked<T>(task: () => Promise<T>): Promise<T> {
  const run = chain.then(task, task);
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function empty(): FileShape {
  return { users: [], sessions: [], history: {} };
}

async function load(): Promise<FileShape> {
  try {
    const parsed = JSON.parse(await readFile(await storeFile(), "utf8")) as Partial<FileShape>;
    return {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
      history: parsed.history && typeof parsed.history === "object" ? parsed.history : {},
    };
  } catch {
    return empty();
  }
}

async function save(data: FileShape) {
  const file = await storeFile();
  const temp = `${file}.tmp`;
  await writeFile(temp, JSON.stringify(data));
  await rename(temp, file);
}

function tokenHash(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function passwordHash(password: string, salt: string) {
  return scryptSync(password, salt, 32).toString("hex");
}

function passwordsMatch(password: string, user: User) {
  const left = Buffer.from(passwordHash(password, user.salt), "hex");
  const right = Buffer.from(user.hash, "hex");
  return left.length === right.length && timingSafeEqual(left, right);
}

export function checkUsername(username: string): string | null {
  const name = username.trim();
  if (!NAME.test(name)) return "Use 3–24 letters, numbers, or underscores.";
  return null;
}

export function checkPassword(password: string): string | null {
  if (password.length < 6 || password.length > 72) return "Password needs 6 to 72 characters.";
  return null;
}

function issue(data: FileShape, username: string) {
  const token = randomBytes(32).toString("hex");
  data.sessions = data.sessions.filter((session) => session.expires > Date.now());
  data.sessions.push({ tokenHash: tokenHash(token), username, expires: Date.now() + 30 * 24 * 60 * 60 * 1000 });
  return token;
}

export function registerAccount(username: string, password: string) {
  const nameError = checkUsername(username);
  if (nameError) return Promise.reject(new Error(nameError));
  const passwordError = checkPassword(password);
  if (passwordError) return Promise.reject(new Error(passwordError));
  const name = username.trim();
  return locked(async () => {
    const data = await load();
    if (data.users.some((user) => user.username === name)) throw new Error("That username is taken.");
    const salt = randomBytes(16).toString("hex");
    data.users.push({ username: name, salt, hash: passwordHash(password, salt) });
    data.history[name] = data.history[name] ?? [];
    const token = issue(data, name);
    await save(data);
    return { token, username: name, history: data.history[name] ?? [] };
  });
}

export function loginAccount(username: string, password: string) {
  const nameError = checkUsername(username);
  if (nameError) return Promise.reject(new Error(nameError));
  const passwordError = checkPassword(password);
  if (passwordError) return Promise.reject(new Error(passwordError));
  const name = username.trim();
  return locked(async () => {
    const data = await load();
    let user = data.users.find((item) => item.username === name);
    let created = false;
    if (!user) {
      const salt = randomBytes(16).toString("hex");
      user = { username: name, salt, hash: passwordHash(password, salt) };
      data.users.push(user);
      data.history[name] = data.history[name] ?? [];
      created = true;
    } else if (!passwordsMatch(password, user)) {
      throw new Error("Username or password is wrong.");
    }
    const token = issue(data, user.username);
    await save(data);
    return { token, username: user.username, history: data.history[user.username] ?? [], created };
  });
}

export function logoutAccount(token: string) {
  return locked(async () => {
    const data = await load();
    const hash = tokenHash(token);
    data.sessions = data.sessions.filter((session) => session.tokenHash !== hash);
    await save(data);
  });
}

export function userForToken(token: string) {
  return locked(async () => {
    if (!token) return null;
    const data = await load();
    const hash = tokenHash(token);
    const session = data.sessions.find((item) => item.tokenHash === hash && item.expires > Date.now());
    return session?.username ?? null;
  });
}

export function historyFor(username: string) {
  return locked(async () => {
    const data = await load();
    return data.history[username] ?? [];
  });
}

function cleanParams(raw: unknown, depth = 0): Record<string, unknown> | undefined {
  if (depth > 4 || !raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(raw).slice(0, 24)) {
    if (!/^[A-Za-z0-9_]{1,32}$/.test(key)) continue;
    const cleaned = cleanParamValue(value, depth + 1);
    if (cleaned !== undefined) out[key] = cleaned;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function cleanParamValue(value: unknown, depth: number): unknown {
  if (depth > 4) return undefined;
  if (typeof value === "string") return value.slice(0, 80);
  if (typeof value === "number") return Number.isFinite(value) ? value : undefined;
  if (typeof value === "boolean") return value;
  if (Array.isArray(value)) {
    return value
      .slice(0, 8)
      .map((item) => cleanParamValue(item, depth + 1))
      .filter((item) => item !== undefined);
  }
  if (value && typeof value === "object") return cleanParams(value, depth);
  return undefined;
}

export function cleanHistory(raw: unknown): SavedEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: SavedEntry[] = [];
  for (const item of raw.slice(0, 40)) {
    if (!item || typeof item !== "object") continue;
    const row = item as Record<string, unknown>;
    if (typeof row.id !== "string" || typeof row.title !== "string") continue;
    const facts: SavedFact[] = [];
    if (Array.isArray(row.facts)) {
      for (const fact of row.facts.slice(0, 12)) {
        if (!fact || typeof fact !== "object") continue;
        const field = fact as Record<string, unknown>;
        if (typeof field.label !== "string") continue;
        facts.push({
          label: field.label.slice(0, 40),
          mm: typeof field.mm === "number" && Number.isFinite(field.mm) ? field.mm : undefined,
          text: typeof field.text === "string" ? field.text.slice(0, 80) : undefined,
        });
      }
    }
    const params = cleanParams(row.params);
    entries.push({
      id: row.id.slice(0, 80),
      at: typeof row.at === "number" && Number.isFinite(row.at) ? row.at : Date.now(),
      tool: typeof row.tool === "string" ? row.tool.slice(0, 40) : "",
      title: row.title.slice(0, 80),
      facts,
      note: typeof row.note === "string" ? row.note.slice(0, 500) : "",
      ...(params ? { params } : {}),
    });
  }
  return entries;
}

export function writeHistory(username: string, raw: unknown) {
  const entries = cleanHistory(raw);
  return locked(async () => {
    const data = await load();
    if (!data.users.some((user) => user.username === username)) throw new Error("Not signed in.");
    data.history[username] = entries;
    await save(data);
    return entries;
  });
}

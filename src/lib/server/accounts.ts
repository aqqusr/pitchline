import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

export type SavedFact = { label: string; mm?: number; text?: string };

export type SavedEntry = {
  id: string;
  at: number;
  tool: string;
  title: string;
  facts: SavedFact[];
  note: string;
};

type User = { username: string; salt: string; hash: string };
type Session = { tokenHash: string; username: string; expires: number };

type FileShape = {
  users: User[];
  sessions: Session[];
  history: Record<string, SavedEntry[]>;
};

const file = path.join(process.cwd(), "data", "accounts.json");
const NAME = /^[A-Za-z0-9_]{3,24}$/;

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
    const parsed = JSON.parse(await readFile(file, "utf8")) as Partial<FileShape>;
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
  await mkdir(path.dirname(file), { recursive: true });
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
  const name = username.trim();
  return locked(async () => {
    const data = await load();
    const user = data.users.find((item) => item.username === name);
    if (!user || !passwordsMatch(password, user)) throw new Error("Username or password is wrong.");
    const token = issue(data, user.username);
    await save(data);
    return { token, username: user.username, history: data.history[user.username] ?? [] };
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
    entries.push({
      id: row.id.slice(0, 80),
      at: typeof row.at === "number" && Number.isFinite(row.at) ? row.at : Date.now(),
      tool: typeof row.tool === "string" ? row.tool.slice(0, 40) : "",
      title: row.title.slice(0, 80),
      facts,
      note: typeof row.note === "string" ? row.note.slice(0, 500) : "",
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

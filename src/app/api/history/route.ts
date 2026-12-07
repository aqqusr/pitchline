import { historyFor, userForToken, writeHistory } from "@/lib/server/accounts";
import { readSessionToken, sessionResponse } from "@/lib/server/session-cookie";

async function username() {
  return userForToken(await readSessionToken());
}

export async function GET() {
  const name = await username();
  if (!name) return sessionResponse({ error: "Not signed in." }, undefined, 401);
  return sessionResponse({ history: await historyFor(name) });
}

export async function PUT(request: Request) {
  const name = await username();
  if (!name) return sessionResponse({ error: "Not signed in." }, undefined, 401);
  const body = (await request.json()) as { history?: unknown };
  const history = await writeHistory(name, body.history);
  return sessionResponse({ history });
}

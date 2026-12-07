import { userForToken } from "@/lib/server/accounts";
import { readSessionToken, sessionResponse } from "@/lib/server/session-cookie";

export async function GET() {
  const username = await userForToken(await readSessionToken());
  return sessionResponse({ username });
}

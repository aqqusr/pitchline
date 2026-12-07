import { logoutAccount } from "@/lib/server/accounts";
import { readSessionToken, sessionResponse } from "@/lib/server/session-cookie";

export async function POST() {
  const token = await readSessionToken();
  if (token) await logoutAccount(token);
  return sessionResponse({ ok: true }, null);
}

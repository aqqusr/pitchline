import { loginAccount } from "@/lib/server/accounts";
import { sessionResponse } from "@/lib/server/session-cookie";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { username?: string; password?: string };
    const result = await loginAccount(body.username ?? "", body.password ?? "");
    return sessionResponse({ username: result.username, history: result.history }, result.token);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Username or password is wrong.";
    return sessionResponse({ error: message }, undefined, 401);
  }
}

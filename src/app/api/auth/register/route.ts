import { registerAccount } from "@/lib/server/accounts";
import { sessionResponse } from "@/lib/server/session-cookie";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { username?: string; password?: string };
    const result = await registerAccount(body.username ?? "", body.password ?? "");
    return sessionResponse({ username: result.username, history: result.history }, result.token);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not register.";
    const status = message === "That username is taken." ? 409 : 400;
    return sessionResponse({ error: message }, undefined, status);
  }
}

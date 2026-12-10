import { registerAccount } from "@/lib/server/accounts";
import { sessionResponse } from "@/lib/server/session-cookie";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { username?: string; password?: string };
    const result = await registerAccount(body.username ?? "", body.password ?? "");
    return sessionResponse({ username: result.username, history: result.history }, result.token);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not register.";
    if (message === "That username is taken.") return sessionResponse({ error: message }, undefined, 409);
    const known =
      message === "Use 3–24 letters, numbers, or underscores." || message === "Password needs 6 to 72 characters.";
    return sessionResponse({ error: known ? message : "Could not register." }, undefined, 400);
  }
}

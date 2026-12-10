import { loginAccount } from "@/lib/server/accounts";
import { sessionResponse } from "@/lib/server/session-cookie";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { username?: string; password?: string };
    const result = await loginAccount(body.username ?? "", body.password ?? "");
    return sessionResponse(
      { username: result.username, history: result.history, created: result.created },
      result.token,
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not sign in.";
    const known =
      message === "Username or password is wrong." ||
      message === "Use 3–24 letters, numbers, or underscores." ||
      message === "Password needs 6 to 72 characters.";
    return sessionResponse({ error: known ? message : "Could not sign in." }, undefined, 401);
  }
}

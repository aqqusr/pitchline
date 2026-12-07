import { cookies } from "next/headers";
import { NextResponse } from "next/server";

export const SESSION_COOKIE = "pitchline_session";

export async function readSessionToken() {
  const jar = await cookies();
  return jar.get(SESSION_COOKIE)?.value ?? "";
}

export function sessionResponse(body: unknown, token?: string | null, status = 200) {
  const response = NextResponse.json(body, { status });
  if (typeof token === "string" && token.length > 0) {
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
      secure: process.env.NODE_ENV === "production",
    });
  } else if (token === null) {
    response.cookies.set(SESSION_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
  }
  return response;
}

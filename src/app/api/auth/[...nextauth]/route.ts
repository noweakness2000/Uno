import { NextRequest, NextResponse } from "next/server";
import { handlers } from "@/auth";
import {
  isDirectProviderSigninGet,
  resolvePublicOrigin,
  sanitizeAuthCallbackUrl,
} from "@/lib/auth-url-guard";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const url = req.nextUrl.clone();
  const publicOrigin = resolvePublicOrigin({
    authUrl: process.env.AUTH_URL,
    forwardedProto: req.headers.get("x-forwarded-proto"),
    forwardedHost: req.headers.get("x-forwarded-host"),
    fallbackOrigin: url.origin,
  });

  // Direct GET to /api/auth/signin/google is not a valid Auth.js v5 action
  // (sign-in requires CSRF-protected POST). Send visitors cleanly to /login.
  if (isDirectProviderSigninGet(url.pathname)) {
    return NextResponse.redirect(new URL("/login", publicOrigin), 302);
  }

  // Normalize non-URL / cross-origin callbackUrl params before Auth.js parses
  // them so malformed query strings never trigger a 500 error page.
  if (url.searchParams.has("callbackUrl")) {
    const raw = url.searchParams.get("callbackUrl");
    const safe = sanitizeAuthCallbackUrl(raw, publicOrigin);
    if (safe !== raw && safe !== null) {
      url.searchParams.set("callbackUrl", safe);
      const cleanReq = new NextRequest(url, {
        method: req.method,
        headers: req.headers,
      });
      return handlers.GET(cleanReq);
    }
  }

  return handlers.GET(req);
}

export const POST = handlers.POST;

/**
 * Sanitize Auth.js `callbackUrl` query parameters so non-URL words (e.g. "home")
 * or dangerous schemes (e.g. "javascript:alert(1)") never crash Auth.js's
 * `new URL()` parser with HTTP 500 or escape the app origin.
 */
export function sanitizeAuthCallbackUrl(
  raw: string | null,
  requestOrigin: string
): string | null {
  if (raw === null) return null;
  const trimmed = raw.trim();
  if (!trimmed) return "/";
  // Allow clean relative paths starting with a single slash.
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return trimmed;
  }
  // Allow same-origin http(s) URLs only.
  try {
    const parsed = new URL(trimmed);
    if (
      (parsed.protocol === "https:" || parsed.protocol === "http:") &&
      parsed.origin === requestOrigin
    ) {
      return parsed.pathname + parsed.search + parsed.hash;
    }
  } catch {
    // Non-absolute strings like "home" fall through to safe default.
  }
  return "/";
}

/**
 * Auth.js v5 intentionally rejects `GET /api/auth/signin/<provider>` with an
 * UnknownAction error (sign-in must be a CSRF-protected POST). Detecting that
 * direct GET path lets us redirect cleanly to `/login` instead of a 500 error.
 */
export function isDirectProviderSigninGet(pathname: string): boolean {
  return /^\/api\/auth\/signin\/[^/]+\/?$/i.test(pathname);
}

/**
 * Resolve the public origin behind Cloudflare / reverse proxy (avoids leaking
 * internal container origins like http://0.0.0.0:3000 in redirects).
 */
export function resolvePublicOrigin(opts: {
  authUrl?: string;
  forwardedProto?: string | null;
  forwardedHost?: string | null;
  fallbackOrigin: string;
}): string {
  if (opts.authUrl) {
    try {
      return new URL(opts.authUrl).origin;
    } catch {
      /* ignore invalid AUTH_URL */
    }
  }
  const host = opts.forwardedHost?.split(",")[0]?.trim();
  const proto = opts.forwardedProto?.split(",")[0]?.trim() || "https";
  if (host && /^[a-z0-9.-]+(?::\d+)?$/i.test(host)) {
    return `${proto}://${host}`;
  }
  return opts.fallbackOrigin;
}

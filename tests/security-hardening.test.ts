import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  isDirectProviderSigninGet,
  resolvePublicOrigin,
  sanitizeAuthCallbackUrl,
} from "@/lib/auth-url-guard";
import { getLesson } from "@/lib/mock-data";

describe("Auth.js URL guard (F3 & F4)", () => {
  const origin = "https://learnbroto.app";

  test("preserves valid relative and same-origin callbackUrls", () => {
    assert.equal(sanitizeAuthCallbackUrl("/home", origin), "/home");
    assert.equal(
      sanitizeAuthCallbackUrl("/lesson/u1-l1?tab=1", origin),
      "/lesson/u1-l1?tab=1"
    );
    assert.equal(
      sanitizeAuthCallbackUrl("https://learnbroto.app/progress", origin),
      "/progress"
    );
  });

  test("normalizes bare words, dangerous schemes, and cross-origin URLs to /", () => {
    assert.equal(sanitizeAuthCallbackUrl("home", origin), "/");
    assert.equal(sanitizeAuthCallbackUrl("javascript:alert(1)", origin), "/");
    assert.equal(sanitizeAuthCallbackUrl("//evil.example/phish", origin), "/");
    assert.equal(sanitizeAuthCallbackUrl("https://evil.example/home", origin), "/");
    assert.equal(sanitizeAuthCallbackUrl('"><img src=x>', origin), "/");
    assert.equal(sanitizeAuthCallbackUrl("", origin), "/");
    assert.equal(sanitizeAuthCallbackUrl(null, origin), null);
  });

  test("detects direct GETs to provider signin paths only", () => {
    assert.equal(isDirectProviderSigninGet("/api/auth/signin/google"), true);
    assert.equal(isDirectProviderSigninGet("/api/auth/signin/google/"), true);
    assert.equal(isDirectProviderSigninGet("/api/auth/signin"), false);
    assert.equal(isDirectProviderSigninGet("/api/auth/callback/google"), false);
  });

  test("resolves public origin cleanly behind reverse proxies", () => {
    assert.equal(
      resolvePublicOrigin({
        authUrl: "https://learnbroto.app",
        fallbackOrigin: "http://0.0.0.0:3000",
      }),
      "https://learnbroto.app"
    );
    assert.equal(
      resolvePublicOrigin({
        forwardedProto: "https",
        forwardedHost: "learnbroto.app",
        fallbackOrigin: "http://0.0.0.0:3000",
      }),
      "https://learnbroto.app"
    );
  });
});

describe("unit image PNG magic bytes (F15)", () => {
  test("every public/images/units/unit-1..11.png file is a genuine PNG", () => {
    const pngSig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (let i = 1; i <= 11; i++) {
      const p = join(process.cwd(), "public", "images", "units", `unit-${i}.png`);
      const header = readFileSync(p).subarray(0, 8);
      assert.equal(
        header.equals(pngSig),
        true,
        `unit-${i}.png must start with PNG magic bytes`
      );
    }
  });
});

describe("lesson lookup for real 404s (F18)", () => {
  test("returns lesson for valid slugs and undefined for invalid slugs", () => {
    assert.ok(getLesson("u1-l1"));
    assert.ok(getLesson("u16-l12"));
    assert.equal(getLesson("u17-l1"), undefined);
    assert.equal(getLesson("u1-L1"), undefined);
    assert.equal(getLesson("999"), undefined);
  });
});

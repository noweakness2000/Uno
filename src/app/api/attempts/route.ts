import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { getDb, hasDatabase } from "@/db";
import { lessonAttempts } from "@/db/schema";

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, no-cache, max-age=0, must-revalidate",
  "CDN-Cache-Control": "no-store",
  "Cloudflare-CDN-Cache-Control": "no-store",
};

const attemptSchema = z.object({
  lessonId: z.string().trim().min(1).max(64),
  lessonKind: z.enum(["lesson", "story", "checkpoint"]).default("lesson"),
  score: z.number().int().min(0).max(100),
  tier: z.enum(["gold", "silver", "bronze", "practice"]),
  correctCount: z.number().int().min(0).max(500),
  nearMissCount: z.number().int().min(0).max(500).default(0),
  wrongCount: z.number().int().min(0).max(500),
  skippedCount: z.number().int().min(0).max(500).default(0),
  hintsUsed: z.number().int().min(0).max(500).default(0),
  durationMs: z.number().int().min(0).max(3_600_000).default(0),
  earnedXp: z.number().int().min(0).max(500).default(0),
  passed: z.boolean(),
});

/**
 * Record one completed lesson or checkpoint attempt for the signed-in user.
 * Fails gracefully in demo/no-DB environments — never blocks the learner.
 */
export async function POST(req: Request) {
  if (!hasDatabase()) {
    return NextResponse.json(
      { error: "Database unavailable" },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
  const session = await auth();
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Unauthorized" },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const parsed = attemptSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid attempt payload" },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const data = parsed.data;
  const db = getDb();

  try {
    await db.insert(lessonAttempts).values({
      userId: session.user.id,
      lessonId: data.lessonId,
      lessonKind: data.lessonKind,
      score: data.score,
      tier: data.tier,
      correctCount: data.correctCount,
      nearMissCount: data.nearMissCount,
      wrongCount: data.wrongCount,
      skippedCount: data.skippedCount,
      hintsUsed: data.hintsUsed,
      durationMs: data.durationMs,
      earnedXp: data.earnedXp,
      passed: data.passed,
    });
    return NextResponse.json({ ok: true }, { status: 201, headers: NO_STORE_HEADERS });
  } catch {
    // Graceful fallback if the additive migration hasn't been applied on Postgres yet.
    return NextResponse.json(
      { ok: false, skipped: true },
      { status: 202, headers: NO_STORE_HEADERS }
    );
  }
}

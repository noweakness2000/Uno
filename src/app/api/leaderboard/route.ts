import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { auth } from "@/auth";
import { getDb, hasDatabase } from "@/db";
import { accounts, users } from "@/db/schema";
import { formatLeaderboardEntries } from "@/lib/leaderboard";

const LIMIT = 50;

const NO_STORE_HEADERS = {
  "Cache-Control": "private, no-store, no-cache, max-age=0, must-revalidate",
  "CDN-Cache-Control": "no-store",
  "Cloudflare-CDN-Cache-Control": "no-store",
};

/**
 * Public leaderboard — Google OAuth users only (join accounts.provider = google).
 * Demo/local/anonymous never appear. No internal IDs, emails, or secrets. Motivational only.
 */
export async function GET() {
  if (!hasDatabase()) {
    return NextResponse.json(
      { error: "Database unavailable", entries: [] },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const session = await auth();
  const meId = session?.user?.id ?? null;

  const db = getDb();
  const rows = await db
    .selectDistinct({
      id: users.id,
      displayName: users.displayName,
      name: users.name,
      xp: users.xp,
      streak: users.streak,
    })
    .from(users)
    .innerJoin(accounts, eq(accounts.userId, users.id))
    .where(
      and(
        eq(accounts.provider, "google"),
        sql`(${users.onboardingComplete} = true OR ${users.xp} > 0)`
      )
    )
    .orderBy(desc(users.xp), desc(users.streak))
    .limit(LIMIT);

  const entries = formatLeaderboardEntries(rows, meId);

  return NextResponse.json(
    { entries, limit: LIMIT },
    { headers: NO_STORE_HEADERS }
  );
}

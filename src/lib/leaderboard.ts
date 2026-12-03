import { isPlaceholderName } from "@/lib/display-name";

export interface LeaderboardRow {
  id: string;
  displayName: string | null;
  name: string | null;
  xp: number;
  streak: number;
}

/** Public leaderboard entry — never includes internal user IDs or emails. */
export interface PublicLeaderboardEntry {
  rank: number;
  name: string;
  xp: number;
  streak: number;
  isMe: boolean;
}

export function publicDisplayName(
  displayName: string | null | undefined,
  oauthName: string | null | undefined
): string {
  if (!isPlaceholderName(displayName)) return displayName!.trim();
  if (!isPlaceholderName(oauthName)) return oauthName!.trim();
  return "Learner";
}

/**
 * Project raw DB rows to public leaderboard entries.
 * Internal user IDs are used strictly server-side to compute `isMe` and are
 * never emitted in the response payload.
 */
export function formatLeaderboardEntries(
  rows: LeaderboardRow[],
  meId: string | null
): PublicLeaderboardEntry[] {
  return rows.map((row, index) => ({
    rank: index + 1,
    name: publicDisplayName(row.displayName, row.name),
    xp: Math.max(0, Math.trunc(row.xp)),
    streak: Math.max(0, Math.trunc(row.streak)),
    isMe: meId != null && row.id === meId,
  }));
}

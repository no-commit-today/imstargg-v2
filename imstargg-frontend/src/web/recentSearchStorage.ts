import {
  isRecentEntry,
  parseRecentEntries,
  withoutRecentEntry,
  withRecentEntry,
  withRecentPatch,
  type RecentEntry,
  type RecentType,
} from "@/lib/recentEntry";
import { normalizeTag } from "@/lib/tag";

export const RECENTS_KEY = "imstargg.search.recents.v4";
/** v3: v4 와 같은 모양이고 판별자 이름만 `kind` 였다. */
const LEGACY_V3_KEY = "imstargg.search.recents.v3";
/** v2: 플레이어 · 클럽만, `kind` · `tag`. */
const LEGACY_V2_KEY = "imstargg.search.recents.v2";

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function parseArray(ls: Storage, key: string): unknown[] | null {
  const raw = ls.getItem(key);
  if (raw == null) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // 깨진 값은 아래에서 지운다
  }
  ls.removeItem(key);
  return [];
}

function write(ls: Storage, entries: RecentEntry[]): void {
  try {
    ls.setItem(RECENTS_KEY, JSON.stringify(entries));
  } catch {
    // QuotaExceededError · SecurityError 는 조용히 버린다
  }
}

function migrateV3(ls: Storage): RecentEntry[] | null {
  const old = parseArray(ls, LEGACY_V3_KEY);
  if (old == null) return null;
  const migrated = old
    .map((e) => {
      if (e == null || typeof e !== "object") return null;
      const { kind, ...rest } = e as Record<string, unknown>;
      return { ...rest, type: kind };
    })
    .filter(isRecentEntry);
  ls.removeItem(LEGACY_V3_KEY);
  return migrated;
}

function migrateV2(ls: Storage): RecentEntry[] {
  const old = parseArray(ls, LEGACY_V2_KEY);
  if (old == null) return [];
  const migrated: RecentEntry[] = [];
  for (const e of old) {
    const r = e as Record<string, unknown> | null;
    if (
      r != null &&
      (r.kind === "player" || r.kind === "club") &&
      typeof r.tag === "string" &&
      typeof r.name === "string" &&
      typeof r.addedAt === "number"
    ) {
      const tag = normalizeTag(r.tag);
      migrated.push({ type: r.kind, key: tag, name: r.name, imageUrl: null, sub: tag, addedAt: r.addedAt });
    }
  }
  ls.removeItem(LEGACY_V2_KEY);
  return migrated;
}

export function readRecents(): RecentEntry[] {
  const ls = storage();
  if (!ls) return [];
  const raw = ls.getItem(RECENTS_KEY);
  if (raw != null) {
    const current = parseRecentEntries(raw);
    if (current == null) ls.removeItem(RECENTS_KEY);
    return current ?? [];
  }
  const migrated = migrateV3(ls) ?? migrateV2(ls);
  if (migrated.length > 0) write(ls, migrated);
  return migrated;
}

export function addRecent(e: Omit<RecentEntry, "addedAt">): void {
  const ls = storage();
  if (!ls) return;
  write(ls, withRecentEntry(readRecents(), e, Date.now()));
}

export function updateRecent(
  type: RecentType,
  key: string,
  patch: Partial<Pick<RecentEntry, "name" | "imageUrl" | "sub">>,
): void {
  const ls = storage();
  if (!ls) return;
  const list = readRecents();
  const patched = withRecentPatch(list, type, key, patch);
  if (patched !== list) write(ls, patched);
}

export function deleteRecent(type: RecentType, key: string): void {
  const ls = storage();
  if (!ls) return;
  write(ls, withoutRecentEntry(readRecents(), type, key));
}

export function clearRecents(): void {
  storage()?.removeItem(RECENTS_KEY);
}

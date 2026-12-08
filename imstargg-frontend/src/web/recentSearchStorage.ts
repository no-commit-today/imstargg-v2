import { normalizeTag } from "@/lib/tag";

export type RecentKind = "player" | "club" | "brawler" | "event";

export interface RecentEntry {
  kind: RecentKind;
  /** player · club 은 normalizeTag 결과("#ABC"), brawler · event 는 String(id) */
  key: string;
  name: string;
  imageUrl: string | null;
  /** 보조 글. player · club 은 태그, brawler 는 역할 이름, event 는 모드 이름 */
  sub: string | null;
  addedAt: number;
}

export const RECENTS_KEY = "imstargg.search.recents.v3";
export const RECENTS_LIMIT = 10;
const LEGACY_V2_KEY = "imstargg.search.recents.v2";

const KINDS: readonly RecentKind[] = ["player", "club", "brawler", "event"];

function storage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function isEntry(e: unknown): e is RecentEntry {
  if (e == null || typeof e !== "object") return false;
  const r = e as Record<string, unknown>;
  return (
    KINDS.includes(r.kind as RecentKind) &&
    typeof r.key === "string" &&
    typeof r.name === "string" &&
    (r.imageUrl === null || typeof r.imageUrl === "string") &&
    (r.sub === null || typeof r.sub === "string") &&
    typeof r.addedAt === "number"
  );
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
      migrated.push({ kind: r.kind, key: tag, name: r.name, imageUrl: null, sub: tag, addedAt: r.addedAt });
    }
  }
  ls.removeItem(LEGACY_V2_KEY);
  return migrated;
}

export function readRecents(): RecentEntry[] {
  const ls = storage();
  if (!ls) return [];
  const current = parseArray(ls, RECENTS_KEY);
  if (current != null) return current.filter(isEntry);
  const migrated = migrateV2(ls);
  if (migrated.length > 0) write(ls, migrated);
  return migrated;
}

export function addRecent(e: Omit<RecentEntry, "addedAt">): void {
  const ls = storage();
  if (!ls) return;
  const rest = readRecents().filter((r) => !(r.kind === e.kind && r.key === e.key));
  write(ls, [{ ...e, addedAt: Date.now() }, ...rest].slice(0, RECENTS_LIMIT));
}

export function updateRecent(
  kind: RecentKind,
  key: string,
  patch: Partial<Pick<RecentEntry, "name" | "imageUrl" | "sub">>,
): void {
  const ls = storage();
  if (!ls) return;
  const list = readRecents();
  if (!list.some((r) => r.kind === kind && r.key === key)) return;
  write(
    ls,
    list.map((r) => (r.kind === kind && r.key === key ? { ...r, ...patch } : r)),
  );
}

export function deleteRecent(kind: RecentKind, key: string): void {
  const ls = storage();
  if (!ls) return;
  write(
    ls,
    readRecents().filter((r) => !(r.kind === kind && r.key === key)),
  );
}

export function clearRecents(): void {
  storage()?.removeItem(RECENTS_KEY);
}

export type RecentType = "player" | "club" | "brawler" | "event";

/** 최근 검색 한 건. */
export interface RecentEntry {
  type: RecentType;
  /** player · club 은 normalizeTag 결과("#ABC"), brawler · event 는 String(id) */
  key: string;
  name: string;
  imageUrl: string | null;
  /** 보조 글. player · club 은 태그, brawler 는 역할 이름, event 는 모드 이름 */
  sub: string | null;
  addedAt: number;
}

/** 최근 검색에 남기는 건수. */
export const RECENTS_LIMIT = 10;

const RECENT_TYPES: readonly RecentType[] = ["player", "club", "brawler", "event"];

export function isRecentEntry(value: unknown): value is RecentEntry {
  if (value == null || typeof value !== "object") return false;
  const r = value as Record<string, unknown>;
  return (
    RECENT_TYPES.includes(r.type as RecentType) &&
    typeof r.key === "string" &&
    typeof r.name === "string" &&
    (r.imageUrl === null || typeof r.imageUrl === "string") &&
    (r.sub === null || typeof r.sub === "string") &&
    typeof r.addedAt === "number"
  );
}

/** 저장한 글자를 목록으로 읽는다. 깨졌거나 배열이 아니면 null, 모양이 다른 항목만 뺀다. */
export function parseRecentEntries(raw: string): RecentEntry[] | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isRecentEntry) : null;
  } catch {
    return null;
  }
}

const isEntryOf = (type: RecentType, key: string) => (e: RecentEntry) => e.type === type && e.key === key;

/** 맨 앞에 더한다. type 과 key 가 같은 항목은 하나만 남는다. */
export function withRecentEntry(list: readonly RecentEntry[], input: Omit<RecentEntry, "addedAt">, now: number): RecentEntry[] {
  return [{ ...input, addedAt: now }, ...withoutRecentEntry(list, input.type, input.key)].slice(0, RECENTS_LIMIT);
}

export function withoutRecentEntry(list: readonly RecentEntry[], type: RecentType, key: string): RecentEntry[] {
  const isTarget = isEntryOf(type, key);
  return list.filter((e) => !isTarget(e));
}

/** 차례와 addedAt 을 두고 보이는 값만 고친다. 없는 항목이면 받은 배열 그대로다(다시 저장하지 않게). */
export function withRecentPatch(
  list: RecentEntry[],
  type: RecentType,
  key: string,
  patch: Partial<Pick<RecentEntry, "name" | "imageUrl" | "sub">>,
): RecentEntry[] {
  const isTarget = isEntryOf(type, key);
  return list.some(isTarget) ? list.map((e) => (isTarget(e) ? { ...e, ...patch } : e)) : list;
}

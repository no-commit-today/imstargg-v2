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

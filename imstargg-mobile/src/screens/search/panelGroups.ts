import type { SearchGroupKey } from "@/features/search/groupText";
import type { RecentInput } from "@/features/search/recentOf";
import type { RecentEntry, RecentType } from "@/lib/recentEntry";
import { routes } from "@/lib/routes";

/** 칸 아래 목록의 한 줄. */
export interface PanelRow {
  key: string;
  type: RecentType;
  href: string;
  name: string;
  /** 이름 아래의 작은 글. */
  sub: string | null;
  imageUrl: string | null;
  /** 줄 전체가 읽히는 한 문장. */
  label: string;
  /** 고르면 최근 검색에 더할 값. 더하지 않는 줄은 null 이다. */
  recent: RecentInput | null;
}

export interface PanelGroup {
  key: SearchGroupKey | "recents";
  title: string;
  /** 줄이 없을 때의 글. */
  empty: string;
  rows: readonly PanelRow[];
}

const HREF: Record<RecentType, (key: string) => string> = {
  player: routes.player,
  club: routes.club,
  brawler: routes.brawler,
  event: routes.event,
};

function recentRow({ type, key, name, imageUrl, sub }: RecentEntry): PanelRow {
  return {
    // 플레이어와 클럽은 태그가 같을 수 있다
    key: `${type}:${key}`,
    type,
    href: HREF[type](key),
    name,
    sub,
    imageUrl,
    label: sub ? `${name}, ${sub}` : name,
    recent: { type, key, name, imageUrl, sub },
  };
}

/** 최근 검색의 묶음. */
export const recentGroup = (entries: readonly RecentEntry[]): PanelGroup => ({
  key: "recents",
  title: "최근 검색",
  empty: "최근 검색이 없어요",
  rows: entries.map(recentRow),
});

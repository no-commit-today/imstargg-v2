import { COUNTRY_CODES, COUNTRY_LABELS, type Country } from "@/domains/ranking/country";
import type { BrawlerRanking } from "@/domains/ranking/model";
import type { SelectOption } from "@/ds/components";
import { buildQuery } from "@/lib/http/client";
import { formatNumber } from "@/lib/format";
import { routes } from "@/lib/routes";

/** 첫 HTML 에 들어가는 랭킹 국가. 국가는 주소에 남기지 않는 로컬 상태라 서버는 글로벌만 받는다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절). */
export const DEFAULT_COUNTRY: Country = "global";

/** 접는 카드 '콜트 랭킹 TOP 5' 의 줄 수. 응답은 더 길다. */
export const RANKING_TOP = 5;

export interface RankingRowView {
  /** 태그. */
  key: string;
  rank: number;
  /** 순위 변동(양수가 오름, 0 이면 보이지 않는다). 지난 랭킹에 없던 줄은 "new"('신규', 랭킹 화면과 같다). */
  change: number | "new";
  name: string;
  href: string;
  iconUrl: string | null;
  /** 작은 줄: 클럽 이름, 없으면 '클럽 없음'(보드). */
  club: string;
  trophies: string;
}

export function topRankings(list: readonly BrawlerRanking[]): RankingRowView[] {
  return list.slice(0, RANKING_TOP).map((r) => ({
    key: r.player.tag,
    rank: r.rank,
    // 백엔드는 지난 랭킹에 없던 줄의 변동을 null 로 준다(결정 기록 `design-mockups/project/docs/DECISIONS.md` 41). 랭킹 화면(app/rankings/_lib)과 같은 규칙이고,
    // 다른 최상위 경로의 _lib 는 부르지 않아 한 줄을 둘 둔다.
    change: r.rankChange ?? "new",
    name: r.player.name,
    href: routes.player(r.player.tag),
    iconUrl: r.player.iconImageUrl,
    club: r.player.clubName.trim() === "" ? "클럽 없음" : r.player.clubName,
    trophies: formatNumber(r.trophies),
  }));
}

/** 국가 셀렉트(글로벌부터). 이 화면에서는 주소에 남기지 않는 로컬 상태다(설계 5절). */
export const COUNTRY_OPTIONS: readonly SelectOption<Country>[] = COUNTRY_CODES.map((c) => ({ value: c, label: COUNTRY_LABELS[c] }));

/** '전체 랭킹' 링크: 브롤러 랭킹 주소의 `brawler` · `country`(글로벌이면 뺀다, 설계 5절 주소 키). */
export function fullRankingHref(brawlerId: number, country: Country): string {
  return `${routes.brawlerRankings()}${buildQuery({ brawler: brawlerId, country: country === "global" ? null : country })}`;
}

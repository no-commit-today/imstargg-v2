import type { Brawler } from "@/domains/brawler/model";
import { CLUB_MAX_MEMBERS } from "@/domains/club/members";
import { COUNTRY_CODES, COUNTRY_LABELS, type Country } from "@/domains/ranking/country";
import type { BrawlerRanking, ClubRanking, PlayerRanking } from "@/domains/ranking/model";
import type { SelectOption } from "@/ds/components";
import { formatNumber } from "@/lib/format";
import { routes } from "@/lib/routes";

/** 첫 HTML 의 국가. 국가 · 브롤러는 주소(shallow)로 바꾸고 서버(ISR)는 글로벌만 받는다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절). */
export const DEFAULT_COUNTRY: Country = "global";

/** 처음 보이는 줄 수이자 [더 보기] 한 번에 더 보이는 줄 수(보드: 20행 + 더 보기). 응답은 이미 다 받아 둔다. */
export const RANKING_PAGE = 20;

/** 표 한 줄(플레이어 · 브롤러 · 클럽 랭킹 공용). 응답에 없는 값(랭킹 갱신 시각)은 두지 않는다. */
export interface RankingRowView {
  key: string;
  rank: number;
  /** 순위 변동(양수가 오름). 지난 랭킹에 없던 줄은 "new"('신규'). */
  change: number | "new";
  name: string;
  href: string;
  /** 얼굴 칸: 플레이어 아이콘 · 클럽 배지(둘 다 중립 바탕 정사각). */
  type: "player" | "club";
  imageUrl: string | null;
  /** 작은 줄 글자: 플레이어는 클럽 이름(없으면 '클럽 없음'), 클럽은 태그. */
  sub: string;
  /** 작은 줄 끝의 숫자(클럽 '· 멤버 n/30', 말줄임되지 않는 쪽). 플레이어는 null. */
  subNum: string | null;
  trophies: string;
}

/** 백엔드는 지난 랭킹에 없던 줄의 변동을 null 로 준다(보드 · 와이어프레임: '신규'). */
const changeOf = (rankChange: number | null): number | "new" => rankChange ?? "new";

export function playerRankingRow(r: PlayerRanking | BrawlerRanking): RankingRowView {
  const club = r.player.clubName.trim();
  return {
    key: r.player.tag,
    rank: r.rank,
    change: changeOf(r.rankChange),
    name: r.player.name,
    href: routes.player(r.player.tag),
    type: "player",
    imageUrl: r.player.iconImageUrl,
    sub: club === "" ? "클럽 없음" : r.player.clubName,
    subNum: null,
    trophies: formatNumber(r.trophies),
  };
}

export function clubRankingRow(r: ClubRanking): RankingRowView {
  return {
    key: r.tag,
    rank: r.rank,
    change: changeOf(r.rankChange),
    name: r.name,
    href: routes.club(r.tag),
    type: "club",
    imageUrl: r.badgeImageUrl,
    sub: r.tag,
    subNum: `· 멤버 ${r.memberCount}/${CLUB_MAX_MEMBERS}`,
    trophies: formatNumber(r.trophies),
  };
}

/** 표 이름(보드 `aria-label="한국 플레이어 트로피 랭킹"`). 대상은 '플레이어' · '클럽' · 브롤러 이름. */
export function rankingTableLabel(country: Country, subject: string): string {
  return `${COUNTRY_LABELS[country]} ${subject} 트로피 랭킹`;
}

/** 국가 셀렉트(글로벌부터). 브롤러 상세의 같은 상수와는 주소가 달라 따로 둔다(중복 > 추상화). */
export const COUNTRY_OPTIONS: readonly SelectOption<Country>[] = COUNTRY_CODES.map((c) => ({ value: c, label: COUNTRY_LABELS[c] }));

/** 브롤러 셀렉트: 핀과 이름, 받은 목록 순서 그대로(첫 브롤러가 서버 첫 데이터의 브롤러다). */
export function brawlerOptions(brawlers: readonly Brawler[]): SelectOption<string>[] {
  return brawlers.map((b) => ({ value: String(b.id), label: b.name, iconUrl: b.pinImageUrl ?? undefined }));
}

/** 주소의 `brawler`(id 글자)를 목록 안의 id 로. 없거나 모르는 값이면 첫 브롤러, 목록이 비면 null. */
export function pickBrawlerId(brawlers: readonly Brawler[], raw: string): number | null {
  const id = Number(raw);
  if (raw !== "" && brawlers.some((b) => b.id === id)) return id;
  return brawlers[0]?.id ?? null;
}

import { fameLabel } from "@/domains/player/fameTierLabels";
import type { Player } from "@/domains/player/model";
import { formatNumber } from "@/lib/format";
import { routes } from "@/lib/routes";
import { normalizeTag } from "@/lib/tag";

/** 머리(README ProfileHero 플레이어)의 글자 · 주소 · 그림. */
export interface ProfileView {
  name: string;
  tag: string;
  iconUrl: string | null;
  level: string;
  prestige: string;
  /** label 은 줄 글자('태양 명성 II'), short 는 이름표 '명성' 아래의 값('태양 II'). */
  fame: { label: string; short: string; points: string; imageUrl: string | null } | null;
  /** 3v3 · 솔로 · 듀오 승리, 쇼다운 = 솔로 + 듀오(744 미만 줄, 데이터 공백 문서 `docs/superpowers/specs/2026-12-07-frontend-redesign-data-gaps.md` 2절). */
  victories3vs3: string;
  victoriesSolo: string;
  victoriesDuo: string;
  victoriesShowdown: string;
  /** 클럽 배지는 응답에 없어 화면이 고정 그림을 쓴다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 7절). */
  club: { tag: string; name: string; href: string } | null;
}

export function toProfileView(p: Player): ProfileView {
  const fame = p.fame
    ? {
        ...fameLabel(p.fame),
        points: formatNumber(p.fame.fame),
        imageUrl: p.fame.tierImageUrl,
      }
    : null;
  return {
    name: p.name,
    tag: normalizeTag(p.tag),
    iconUrl: p.iconImageUrl,
    level: formatNumber(p.expLevel),
    prestige: formatNumber(p.totalPrestigeLevel),
    fame,
    victories3vs3: formatNumber(p.victories3vs3),
    victoriesSolo: formatNumber(p.victoriesSolo),
    victoriesDuo: formatNumber(p.victoriesDuo),
    victoriesShowdown: formatNumber(p.victoriesSolo + p.victoriesDuo),
    club: p.club ? { tag: p.club.tag, name: p.club.name, href: routes.club(p.club.tag) } : null,
  };
}

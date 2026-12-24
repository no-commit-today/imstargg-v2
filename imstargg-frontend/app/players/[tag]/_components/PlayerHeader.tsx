import { Fragment, type ReactNode } from "react";
import Link from "next/link";
import { BrawlerAvatar, CLUB_FALLBACK_SRC, GameImage, ProfileHero, ProfileRecord, ProfileSub } from "@/ds/components";
import { RenewalButton } from "@/features/renewal/RenewalButton";
import { TagCopyButton } from "@/features/tag-copy/TagCopyButton";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import { formatNumber } from "@/lib/format";
import { toProfileView, toRankedRecord, type ProfileView, type RankedRecordView } from "../_lib/headerView";
import type { PlayerShell } from "../_lib/loadPlayerShell";
import { PercentileText } from "./PercentileText";

type Found = Extract<PlayerShell, { type: "found" }>;

const TITLE_ID = "player-name";

/** 클럽 링크: 클럽 배지가 응답에 없어 고정 클럽 그림이다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 7절). */
function ClubLink({ club, wide }: { club: NonNullable<ProfileView["club"]>; wide?: boolean }) {
  return (
    <Link
      href={club.href}
      // 요청을 줄이려 끈다. loading 이 없는 동적 주소(클럽 상세)의 미리 받기는 라우터 상태만 받고 쪽 데이터(클럽 로더)는 부르지 않는다.
      prefetch={false}
      className={wide ? "isg-profile__club isg-profile__wide" : "isg-profile__club"}
    >
      <GameImage src={CLUB_FALLBACK_SRC} alt="" />
      <span>{club.name}</span>
    </Link>
  );
}

/** 경쟁전 칸. 점수는 744 이상에서 랭크 이름 옆, 미만에서 첫 작은 줄 맨 앞이다: 두 벌을 두고 CSS 가 하나만 보인다. */
function RankedRecord({ ranked, percentile }: { ranked: RankedRecordView; percentile: string | null }) {
  return (
    <ProfileRecord rank label={ranked.label} value={ranked.rank.name} iconUrl={ranked.rank.iconUrl} aside={ranked.elo} asideWide>
      {percentile ? (
        <ProfileSub>
          <span className="isg-profile__narrow">{ranked.elo} · </span>
          <PercentileText value={percentile} description={METRIC_DESCRIPTION.rankedPercentile} />
        </ProfileSub>
      ) : (
        <ProfileSub narrow>{ranked.elo}</ProfileSub>
      )}
      {ranked.best.length > 0 ? (
        <ProfileSub>
          최고{" "}
          {ranked.best.map((b, i) => (
            <Fragment key={i}>
              {i > 0 ? " · " : null}
              {b.rank}
              <span className="isg-profile__wide"> {b.elo}</span>
            </Fragment>
          ))}
        </ProfileSub>
      ) : null}
    </ProfileRecord>
  );
}

/** 명성 칸. 명성이 없으면 그 자리에 레벨. 744 미만에서는 경쟁전 칸이 없을 때만 보인다(`wide`). */
function FameRecord({ v, wide }: { v: ProfileView; wide: boolean }) {
  return v.fame ? (
    <ProfileRecord label="명성" value={v.fame.short} iconUrl={v.fame.imageUrl} aside={v.fame.points} wide={wide}>
      <ProfileSub>
        레벨 {v.level} · 프레스티지 {v.prestige}
      </ProfileSub>
    </ProfileRecord>
  ) : (
    <ProfileRecord label="레벨" value={v.level} wide={wide}>
      <ProfileSub>프레스티지 {v.prestige}</ProfileSub>
    </ProfileRecord>
  );
}

/** 744 미만의 한 줄: 낱말 사이에 '·'. */
function Line({ items }: { items: ReactNode[] }) {
  return (
    <p className="isg-profile__line">
      {items.map((item, i) => (
        <Fragment key={i}>
          {i > 0 ? <span aria-hidden="true">·</span> : null}
          {item}
        </Fragment>
      ))}
    </p>
  );
}

/**
 * 플레이어 머리(README ProfileHero 플레이어, 결정 기록 `design-mockups/project/docs/DECISIONS.md` 71장). 두 탭이 함께 쓴다.
 * - 744 이상: 트로피 · 경쟁전 · 명성 · 승리. 1024 부터 한 줄, 그 아래에서 경쟁전 칸이 있으면 2×2.
 * - 744 미만: 트로피와 둘째 칸(경쟁전 → 명성 → 레벨 가운데 있는 것), 그 아래 두 줄. 명성이나 레벨이 칸에 들면 첫 줄을 뺀다.
 * 값이 없는 칸은 두지 않는다. 최근 25전투의 승패 · 트로피 변동은 요약 카드(RecentSummary)가 맡는다.
 */
export function PlayerHeader({ shell }: { shell: Found }) {
  const v = toProfileView(shell.player);
  const ranked = toRankedRecord(shell.player.ranked);
  const { player, percentile } = shell;
  const best = `최고 ${formatNumber(player.highestTrophies)}`;

  return (
    <ProfileHero
      name={v.name}
      titleId={TITLE_ID}
      face={<BrawlerAvatar type="player" size={64} name={v.name} imageUrl={v.iconUrl} decorative priority />}
      tagline={
        <>
          <span>{v.tag}</span>
          <TagCopyButton tag={v.tag} />
          {v.club ? (
            <>
              <span className="isg-profile__bar isg-profile__wide" aria-hidden="true" />
              <ClubLink club={v.club} wide />
            </>
          ) : null}
        </>
      }
      renewal={<RenewalButton type="player" tag={v.tag} initial={shell.renewal} end />}
      records={
        <>
          <ProfileRecord label="트로피" value={formatNumber(player.trophies)} iconUrl="/assets/icon_trophy.webp">
            {percentile?.trophy ? (
              <ProfileSub join>
                <span>
                  <PercentileText value={percentile.trophy} description={METRIC_DESCRIPTION.trophyPercentile} />
                </span>
                <span>{best}</span>
              </ProfileSub>
            ) : (
              <ProfileSub>{best}</ProfileSub>
            )}
          </ProfileRecord>
          {ranked ? <RankedRecord ranked={ranked} percentile={percentile?.ranked ?? null} /> : null}
          <FameRecord v={v} wide={ranked !== null} />
          <ProfileRecord label="승리" value={v.victories3vs3} aside="3v3" wide>
            <ProfileSub>
              솔로 {v.victoriesSolo} · 듀오 {v.victoriesDuo}
            </ProfileSub>
          </ProfileRecord>
        </>
      }
      lines={
        <>
          {ranked ? (
            <Line
              items={[
                <span key="level">
                  레벨 <strong>{v.level}</strong>
                </span>,
                <span key="prestige">
                  프레스티지 <strong>{v.prestige}</strong>
                </span>,
                ...(v.fame
                  ? [
                      <span key="fame">
                        <GameImage src={v.fame.imageUrl} alt="" />
                        {v.fame.label} <strong>{v.fame.points}</strong>
                      </span>,
                    ]
                  : []),
              ]}
            />
          ) : null}
          <Line
            items={[
              <span key="3v3">
                3v3 승 <strong>{v.victories3vs3}</strong>
              </span>,
              <span key="showdown">
                쇼다운 승 <strong>{v.victoriesShowdown}</strong>
              </span>,
              ...(v.club ? [<ClubLink key="club" club={v.club} />] : []),
            ]}
          />
        </>
      }
    />
  );
}

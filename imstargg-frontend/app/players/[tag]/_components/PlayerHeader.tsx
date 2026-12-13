import { Fragment } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { BrawlerAvatar, CLUB_FALLBACK_SRC, GameImage, KeyMetric, KeyMetricGroup } from "@/ds/components";
import { RenewalButton } from "@/features/renewal/RenewalButton";
import { TagCopyButton } from "@/features/tag-copy/TagCopyButton";
import { formatNumber } from "@/lib/format";
import { toProfileView, toRankedKpi, toRecentKpis, type ProfileView, type RankedKpi } from "../_lib/headerView";
import type { PlayerShell } from "../_lib/loadPlayerShell";
import { PercentileText } from "./PercentileText";
import { PlayerTabs } from "./PlayerTabs";
import { RecentBattleKpis } from "./RecentBattleKpis";

type Found = Extract<PlayerShell, { type: "found" }>;

/** 클럽 링크(보드 `l-club`): 클럽 배지가 응답에 없어 고정 클럽 그림이다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 7절). 누르는 상자 44px. */
function ClubLink({ club, className }: { club: NonNullable<ProfileView["club"]>; className?: string }) {
  return (
    <Link
      href={club.href}
      // 요청을 줄이려 끈다. loading 이 없는 동적 주소(클럽 상세)의 미리 받기는 라우터 상태만 받고 쪽 데이터(클럽 로더)는 부르지 않는다.
      prefetch={false}
      className={`inline-flex min-h-(--touch-min) items-center gap-4 text-ink-2 no-underline ${className ?? ""}`}
    >
      <GameImage className="flex-none object-contain" src={CLUB_FALLBACK_SRC} alt="" width={20} height={20} />
      <span className="min-w-0 truncate">{club.name}</span>
      <ChevronRight className="isg-icon isg-icon--sm flex-none" aria-hidden="true" />
    </Link>
  );
}

function FameImage({ src }: { src: string | null }) {
  return <GameImage className="flex-none object-contain" src={src} alt="" width={20} height={20} />;
}

/** 값만 ink(보드 `l-strong`). */
function Value({ children }: { children: string }) {
  return <strong className="text-ink">{children}</strong>;
}

/**
 * 경쟁전 칸(README KeyMetric 의 `isg-kpi` 마크업). 점수는 1024 이상에서 값 줄의 랭크 이름 옆(`isg-kpi__aside`), 미만에서 첫 작은 줄
 * 맨 앞이다. 두 벌을 DOM 에 두고 CSS 가 하나만 보인다(결정 기록 `design-mockups/project/docs/DECISIONS.md` 69장).
 * - 백분위가 있으면 첫 작은 줄: 1024 미만 '9,250 [그림] 상위 0.35%', 이상 '[그림] 상위 0.35%'.
 * - 없으면 첫 작은 줄은 1024 미만에만 있는 '9,250' 이다.
 * - 둘째 작은 줄 '최고': 1024 미만은 엘로 숫자를 뺀다(64 · 65장 '최고 마스터 III · 프로' / 데스크탑 '최고 마스터 III 9,512 · 프로 11,979').
 * 값 줄에 이름과 점수의 짝을 두고 작은 줄의 그림이 폭마다 달라 KeyMetric 대신 같은 마크업을 직접 쓴다.
 * 경쟁전 기록이 없거나 지금 랭크가 없으면 값 '–' 이고 작은 줄을 두지 않는다(백분위도 보이지 않는다).
 */
function RankedMetric({ kpi, percentile }: { kpi: RankedKpi | null; percentile: string | null }) {
  const rank = kpi?.rank ?? null;
  return (
    <div className="isg-kpi">
      <p className="isg-kpi__label">{kpi?.label ?? "경쟁전"}</p>
      <p className="isg-kpi__value">
        {kpi && rank ? (
          <>
            <GameImage className="isg-kpi__icon" src={rank.iconUrl} alt="" />
            <span className="isg-kpi__pair">
              <span className="isg-kpi__name">{rank.name}</span>
              <span className="isg-kpi__aside max-lg:hidden">{kpi.elo}</span>
            </span>
          </>
        ) : (
          <span className="text-ink-3">–</span>
        )}
      </p>
      {kpi && rank ? (
        <>
          {percentile ? (
            <p className="isg-kpi__sub">
              <span className="lg:hidden">{kpi.elo}</span>
              {/* 1024 미만: 점수 뒤에 서서 가른다. 이상: 줄 맨 앞. preflight 의 img block 을 inline-block 으로 되돌려 글자와 한 줄에 세운다 */}
              <GameImage
                className="isg-kpi__sub-icon isg-kpi__sub-icon--mid inline-block lg:hidden"
                src="/assets/icon_leaderboards.png"
                alt=""
              />
              <GameImage className="isg-kpi__sub-icon inline-block max-lg:hidden" src="/assets/icon_leaderboards.png" alt="" />
              상위 {percentile}%
            </p>
          ) : (
            <p className="isg-kpi__sub lg:hidden">{kpi.elo}</p>
          )}
          {kpi.best.length > 0 ? (
            <p className="isg-kpi__sub">
              최고{" "}
              {kpi.best.map((b, i) => (
                <Fragment key={i}>
                  {i > 0 ? " · " : null}
                  {b.rank}
                  <span className="max-lg:hidden"> {b.elo}</span>
                </Fragment>
              ))}
            </p>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

/**
 * 플레이어 머리(보드 PlayerDesktop · PlayerMobile 의 프로필 · P1 · 탭, 두 탭 공통). 디자인 시스템에 없는 조립이다(결정 기록 26장).
 * - 1024 이상: 프로필 카드(얼굴 · 이름 · 태그와 클럽 · 레벨 · 프레스티지 · 명성 · 승리 수 · 전적 갱신) → P1 네 칸 → 탭.
 * - 1024 미만: 이름 줄(얼굴 · 이름 · 태그 · 전적 갱신 줄 끝) → P1 2×2 → 명성 두 줄(레벨 · 명성 · 프레스티지 / 3v3 · 쇼다운 승 · 클럽) → 탭.
 * 두 모양의 글자가 달라(쇼다운 승 = 솔로 + 듀오, 클럽 자리) 명성 · 승리 줄은 두 벌을 두고 CSS 로 하나를 숨긴다. 전적 갱신은
 * 한 벌(`isg-refresh--end`)을 두고 1024 이상에서 기본 모양으로 되돌린다: 둘이면 갱신 상태를 두 번 조회한다.
 * P1 의 최근 25전투 두 칸만 클라이언트 칸이다: 서버가 전투 첫 쪽을 받지 못했으면 배틀 탭의 [다시 시도] 가 받은 데이터로 되살아난다.
 */
export function PlayerHeader({ shell }: { shell: Found }) {
  const v = toProfileView(shell.player);
  const ranked = toRankedKpi(shell.player.ranked);
  const { player, percentile } = shell;

  return (
    <>
      <section
        className="isg-card isg-card--desktop flex flex-nowrap items-center gap-12 lg:gap-20 lg:px-24 lg:py-20"
        aria-labelledby="player-name"
      >
        <BrawlerAvatar type="player" size={64} name={v.name} imageUrl={v.iconUrl} decorative priority />
        <div className="flex min-w-0 flex-1 flex-col gap-4">
          <h1 id="player-name" className="isg-page-title truncate">
            {v.name}
          </h1>
          <div className="flex min-w-0 flex-nowrap items-center gap-4 text-(length:--fs-small) leading-(--lh-small) text-ink-2 lg:flex-wrap lg:gap-8">
            <span className="flex-none">{v.tag}</span>
            <TagCopyButton tag={v.tag} />
            {v.club ? (
              <>
                <span className="h-16 w-1 bg-line max-lg:hidden" aria-hidden="true" />
                <ClubLink club={v.club} className="max-lg:hidden" />
              </>
            ) : null}
          </div>
          <div className="small flex min-h-(--lh-small) flex-wrap items-center gap-8 text-ink-2 max-lg:hidden">
            <span>
              레벨 <Value>{v.level}</Value>
            </span>
            <span>
              프레스티지 합계 <Value>{v.prestige}</Value>
            </span>
            {v.fame ? (
              <span className="flex flex-nowrap items-center gap-4">
                <FameImage src={v.fame.imageUrl} />
                {v.fame.label} <Value>{v.fame.points}</Value>
              </span>
            ) : null}
          </div>
          <div className="small flex min-h-(--lh-small) flex-wrap items-center gap-8 text-ink-2 max-lg:hidden">
            <span>
              3v3 승리 <Value>{v.victories3vs3}</Value>
            </span>
            <span>
              솔로 승리 <Value>{v.victoriesSolo}</Value>
            </span>
            <span>
              듀오 승리 <Value>{v.victoriesDuo}</Value>
            </span>
          </div>
        </div>
        <div className="flex-none">
          <RenewalButton type="player" tag={v.tag} initial={shell.renewal} end />
        </div>
      </section>
      <KeyMetricGroup className="lg:grid-cols-4">
        <KeyMetric
          label="트로피"
          value={formatNumber(player.trophies)}
          iconUrl="/assets/icon_trophy.webp"
          sub={[
            percentile?.trophy ? <PercentileText key="percentile" value={percentile.trophy} /> : null,
            `최고 ${formatNumber(player.highestTrophies)}`,
          ]}
        />
        <RankedMetric kpi={ranked} percentile={percentile?.ranked ?? null} />
        <RecentBattleKpis tag={shell.tag} kpis={shell.battles ? toRecentKpis(shell.battles.content) : null} />
      </KeyMetricGroup>
      <div className="caption flex flex-col gap-4 text-ink-2 lg:hidden">
        <div className="flex min-w-0 flex-nowrap items-center gap-8 [&>*]:flex-none">
          <span>
            레벨 <Value>{v.level}</Value>
          </span>
          {v.fame ? (
            <span className="flex flex-nowrap items-center gap-4">
              <FameImage src={v.fame.imageUrl} />
              {v.fame.label} <Value>{v.fame.points}</Value>
            </span>
          ) : null}
          <span>
            프레스티지 합계 <Value>{v.prestige}</Value>
          </span>
        </div>
        <div className="flex min-w-0 flex-nowrap items-center gap-8 [&>*]:flex-none">
          <span>
            3v3 승 <Value>{v.victories3vs3}</Value>
          </span>
          <span>
            쇼다운 승 <Value>{v.victoriesShowdown}</Value>
          </span>
          {v.club ? (
            // 누르는 상자 44 는 위아래로 줄 밖에 걸쳐 줄 높이를 캡션 16 그대로 둔다(보드 `.l-gray__line > .l-club`).
            <ClubLink club={v.club} className="h-(--touch-min) min-h-0 min-w-0 shrink! -my-14" />
          ) : null}
        </div>
      </div>
      <PlayerTabs tag={v.tag} count={`${shell.owned.length}/${shell.brawlerCount}`} />
    </>
  );
}

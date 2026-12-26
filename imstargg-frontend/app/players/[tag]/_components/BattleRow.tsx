"use client";

import { useId, useState } from "react";
import { ChevronDown, Flame, Swords } from "lucide-react";
import { AvatarGroup, BrawlerAvatar, Delta, ModeLabel, ResultBadge, resultRowProps, StarPlayerMark } from "@/ds/components";
import { formatRelativeTime } from "@/lib/time";
import type { BattleRowView, StatsView } from "../_lib/battleRows";
import { BattlePanelView } from "./BattlePanel";

/**
 * 744 이상 전투 행의 격자(보드 `.l-battle__row[data-shape="desktop"]`): 결과 · 시간 | 모드 · 맵 | 내 브롤러 | K/D · 피해 | 팀 | 트로피 | 펼침.
 * 불러온 목록에 전투 수치가 하나도 없으면 K/D · 피해 열을 뺀다('–' 로 채우지 않는다). 남는 폭은 fr 열(모드 · 맵, 팀)이 나눠 갖고,
 * 열이 있을 때는 팀에 더 준다(5대5 의 상대 핀이 덜 잘린다). 머리 줄도 같은 격자를 쓴다.
 * 열 폭의 근거: 설계 `docs/superpowers/specs/2026-12-26-battle-player-stats-design.md` 6절.
 */
export function desktopCols(showStats: boolean): string {
  return showStats ? COLS_WITH_STATS : COLS;
}

const COLS = "md:grid-cols-[72px_minmax(126px,1.3fr)_124px_minmax(150px,1fr)_40px_44px] lg:grid-cols-[72px_minmax(150px,1.3fr)_128px_minmax(176px,1fr)_52px_44px]";
const COLS_WITH_STATS = "md:grid-cols-[72px_minmax(108px,1fr)_124px_52px_minmax(150px,1.3fr)_40px_44px] lg:grid-cols-[72px_minmax(150px,1fr)_128px_76px_minmax(176px,1.3fr)_52px_44px]";

/** 내 전투 수치. 744 이상은 K/D 위 · 피해량 아래 두 줄, 미만은 둘째 줄의 아이콘 둘이다(트로피 변동 뒤). 낭독 글은 줄이지 않은 값 하나다. */
function RowStats({ stats }: { stats: StatsView }) {
  return (
    <div className="flex flex-none items-center gap-4 tabular-nums max-md:order-1 md:grid md:gap-0 md:text-right">
      <span className="isg-sr">{stats.spoken}</span>
      <span className="data-strong max-md:hidden" aria-hidden="true">{`${stats.kills} / ${stats.deaths}`}</span>
      <span className="data text-ink-2 max-md:hidden" aria-hidden="true">
        {stats.damage}
      </span>
      <span className="inline-flex items-center gap-2 md:hidden" aria-hidden="true">
        <Swords size={14} className="text-ink-3" />
        <span>{`${stats.kills}/${stats.deaths}`}</span>
      </span>
      <span className="inline-flex items-center gap-2 md:hidden" aria-hidden="true">
        <Flame size={14} className="text-ink-3" />
        <span>{stats.damageCompact}</span>
      </span>
    </div>
  );
}

/**
 * 전투 한 줄(보드 `l-battle`, ResultBadge README 의 행 면 `isg-result-row`). 마크업은 하나이고 744 경계에서 CSS 로만 자리를 바꾼다:
 * 744 미만은 두 줄(결과 · 모드 · 맵 · 유형 · 몇 분 전 / 내 브롤러 · 파워 · 트로피 · 전투 수치나 쇼다운 인원) + 펼침,
 * 이상은 감싸개를 `contents` 로 풀어 칸마다 격자의 열이 된다. 두 모양의 글자가 다른 곳(모드 그림 칸 · 브롤러 이름 · 팀 핀)만
 * 한쪽에서 숨긴다. 펼친 내용은 처음 펼칠 때 그리고 접어도 남긴다. 열 때마다 위에서 4px 펼침 움직임(`isg-reveal`)이다.
 */
export function BattleRow({ row, now, showStats }: { row: BattleRowView; now: number; showStats: boolean }) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [rendered, setRendered] = useState(false);
  const timeAgo = formatRelativeTime(row.battleTime, now);
  const resultType = row.result?.type;
  const surface = resultType ? resultRowProps(resultType) : { className: "isg-result-row" };

  return (
    <li {...surface}>
      <div
        className={`grid min-h-64 grid-cols-[minmax(0,1fr)_44px] items-center gap-x-8 px-12 py-6 md:min-h-68 md:gap-x-8 md:px-12 md:py-8 lg:gap-x-12 lg:px-16 ${desktopCols(showStats)}`}
      >
        <div className="grid min-w-0 gap-4 md:contents">
          <div className="flex min-w-0 items-center gap-6 md:contents">
            <div className="contents md:grid md:min-w-0 md:justify-items-start md:gap-2">
              {row.result?.type === "rank" ? (
                <ResultBadge result="rank" rank={row.result.rank} />
              ) : row.result ? (
                <ResultBadge result={row.result.type} />
              ) : null}
              <span className="caption flex-none text-ink-2 max-md:order-last max-md:ml-auto" suppressHydrationWarning>
                {timeAgo}
              </span>
              {row.duration ? <span className="caption text-ink-2 max-md:hidden">{row.duration}</span> : null}
            </div>
            <div className="contents md:grid md:min-w-0 md:gap-2">
              <div className="contents md:flex md:flex-wrap md:items-center md:gap-6">
                <ModeLabel variant="tile" mode={row.mode.key} name={row.mode.name} iconUrl={row.mode.iconUrl} className="max-md:hidden" />
                <span className="body-compact-strong flex-none md:hidden">{row.mode.name}</span>
                {row.typeTag ? <span className="isg-tag max-md:order-1">{row.typeTag}</span> : null}
              </div>
              {row.mapName ? <span className="caption min-w-0 truncate text-ink-2 md:pl-30">{row.mapName}</span> : null}
            </div>
          </div>
          <div className="data flex min-w-0 items-center gap-4 md:contents">
            <div className="contents md:flex md:min-w-0 md:items-center md:gap-8">
              {row.me ? (
                <>
                  <BrawlerAvatar
                    size={24}
                    name={row.me.name}
                    rarity={row.me.rarity}
                    imageUrl={row.me.portraitUrl}
                    className="md:rounded-6 md:[--avatar-size:var(--avatar-row)]"
                  />
                  <div className="contents md:grid md:min-w-0">
                    <span className="data-strong truncate max-md:hidden">{row.me.name}</span>
                    <span className="flex flex-none items-center gap-4 text-(length:--fs-data) leading-(--lh-data) font-semibold md:gap-6 md:text-[12px] md:leading-[16px] md:text-ink-2">
                      <span aria-hidden="true">{row.me.power}</span>
                      <span className="isg-sr">{row.me.powerLabel}</span>
                      {row.me.star ? <StarPlayerMark /> : null}
                    </span>
                  </div>
                </>
              ) : null}
            </div>
            {showStats ? (
              row.stats ? (
                <RowStats stats={row.stats} />
              ) : (
                <span className="text-right text-ink-3 max-md:hidden">
                  <span aria-hidden="true">–</span>
                  <span className="isg-sr">처치 · 사망 · 피해량 기록 없음</span>
                </span>
              )
            ) : null}
            <div className="contents md:flex md:min-w-0 md:items-center md:gap-6">
              {row.lineup?.type === "versus" ? (
                <span className="contents max-md:hidden">
                  <span className="isg-sr">우리 팀 </span>
                  <AvatarGroup>
                    {row.lineup.mates.map((p, i) => (
                      <BrawlerAvatar key={i} type="pin" size={24} name={p.name} imageUrl={p.imageUrl} title={p.name} />
                    ))}
                  </AvatarGroup>
                  <span className="caption text-ink-3">vs</span>
                  <span className="isg-sr">상대 팀 </span>
                  <AvatarGroup className="min-w-0 overflow-hidden">
                    {row.lineup.opponents.map((p, i) => (
                      <BrawlerAvatar key={i} type="pin" size={24} name={p.name} imageUrl={p.imageUrl} title={p.name} />
                    ))}
                  </AvatarGroup>
                </span>
              ) : row.lineup ? (
                <span className="caption flex-none text-ink-2 max-md:order-last">{row.lineup.label}</span>
              ) : null}
            </div>
            <div className="flex-none tabular-nums md:justify-self-end md:text-right">
              {row.trophyChange !== null ? (
                <Delta value={row.trophyChange} />
              ) : (
                <span className="text-ink-3">
                  <span aria-hidden="true">–</span>
                  <span className="isg-sr">기록 없음</span>
                </span>
              )}
            </div>
          </div>
        </div>
        {row.panel ? (
          <button
            className="isg-table__toggle"
            type="button"
            aria-label={`${row.mode.name} ${timeAgo} 팀 상세`}
            aria-expanded={open}
            aria-controls={panelId}
            suppressHydrationWarning
            onClick={() => {
              setOpen(!open);
              setRendered(true);
            }}
          >
            <ChevronDown className="isg-icon" aria-hidden="true" />
          </button>
        ) : (
          <span aria-hidden="true" />
        )}
      </div>
      {row.panel ? (
        <div id={panelId} className="mx-8 mb-8 md:mx-16 md:mb-12 md:px-12 md:pb-12" hidden={!open}>
          {/* 펼침 움직임은 안쪽 상자에 단다: 패널이 hidden 에서 풀릴 때마다 다시 보여 열림마다 재생되고, 닫힘은 즉시다. */}
          {rendered ? (
            <div className="isg-reveal">
              <BattlePanelView panel={row.panel} />
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

"use client";

import { useId, useState } from "react";
import { ChevronDown } from "lucide-react";
import { AvatarGroup, BrawlerAvatar, Delta, ModeLabel, ResultBadge, resultRowProps, StarPlayerMark } from "@/ds/components";
import { formatRelativeTime } from "@/lib/time";
import type { BattleRowView } from "../_lib/battleRows";
import { BattlePanelView } from "./BattlePanel";

/**
 * 1024 이상 전투 행의 격자(보드 `.l-battle__row[data-shape="desktop"]`): 결과 · 시간 | 모드 · 맵 | 내 브롤러 | 팀 | 트로피 | 펼침.
 * 보드의 '처치 · 피해' 열(76px)은 응답에 값이 없어 그리지 않는다. 남는 폭은 fr 열(모드 · 맵, 팀)이 나눠 갖는다.
 * 머리 줄도 같은 격자를 쓴다.
 */
export const DESKTOP_COLS = "lg:grid-cols-[72px_minmax(150px,1.3fr)_128px_minmax(176px,1fr)_52px_44px]";

/**
 * 전투 한 줄(보드 `l-battle`, ResultBadge README 의 행 면 `isg-result-row`). 마크업은 하나이고 1024 경계에서 CSS 로만 자리를 바꾼다:
 * 1024 미만은 두 줄(결과 · 모드 · 맵 · 유형 · 몇 분 전 / 내 브롤러 · 파워 · 트로피 · 쇼다운 인원) + 펼침,
 * 이상은 감싸개를 `contents` 로 풀어 칸마다 격자의 열이 된다. 두 모양의 글자가 다른 곳(모드 그림 칸 · 브롤러 이름 · 팀 핀)만
 * 한쪽에서 숨긴다. 펼친 내용은 처음 펼칠 때 그리고 접어도 남긴다. 열 때마다 위에서 4px 펼침 움직임(`isg-reveal`)이다.
 */
export function BattleRow({ row, now }: { row: BattleRowView; now: number }) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [rendered, setRendered] = useState(false);
  const timeAgo = formatRelativeTime(row.battleTime, now);
  const resultType = row.result?.type;
  const surface = resultType ? resultRowProps(resultType) : { className: "isg-result-row" };

  return (
    <li {...surface}>
      <div
        className={`grid min-h-64 grid-cols-[minmax(0,1fr)_44px] items-center gap-x-8 px-12 py-6 lg:min-h-68 lg:gap-x-12 lg:px-16 lg:py-8 ${DESKTOP_COLS}`}
      >
        <div className="grid min-w-0 gap-4 lg:contents">
          <div className="flex min-w-0 items-center gap-6 lg:contents">
            <div className="contents lg:grid lg:min-w-0 lg:justify-items-start lg:gap-2">
              {row.result?.type === "rank" ? (
                <ResultBadge result="rank" rank={row.result.rank} />
              ) : row.result ? (
                <ResultBadge result={row.result.type} />
              ) : null}
              <span className="caption flex-none text-ink-2 max-lg:order-last max-lg:ml-auto" suppressHydrationWarning>
                {timeAgo}
              </span>
              {row.duration ? <span className="caption text-ink-2 max-lg:hidden">{row.duration}</span> : null}
            </div>
            <div className="contents lg:grid lg:min-w-0 lg:gap-2">
              <div className="contents lg:flex lg:flex-wrap lg:items-center lg:gap-6">
                <ModeLabel variant="tile" mode={row.mode.key} name={row.mode.name} iconUrl={row.mode.iconUrl} className="max-lg:hidden" />
                <span className="body-compact-strong flex-none lg:hidden">{row.mode.name}</span>
                {row.typeTag ? <span className="isg-tag max-lg:order-1">{row.typeTag}</span> : null}
              </div>
              {row.mapName ? <span className="caption min-w-0 truncate text-ink-2 lg:pl-30">{row.mapName}</span> : null}
            </div>
          </div>
          <div className="data flex min-w-0 items-center gap-6 lg:contents">
            <div className="contents lg:flex lg:min-w-0 lg:items-center lg:gap-8">
              {row.me ? (
                <>
                  <BrawlerAvatar
                    size={24}
                    name={row.me.name}
                    rarity={row.me.rarity}
                    imageUrl={row.me.portraitUrl}
                    className="lg:rounded-6 lg:[--avatar-size:var(--avatar-row)]"
                  />
                  <div className="contents lg:grid lg:min-w-0">
                    <span className="data-strong truncate max-lg:hidden">{row.me.name}</span>
                    <span className="flex flex-none items-center gap-6 text-(length:--fs-data) leading-(--lh-data) font-semibold lg:text-[12px] lg:leading-[16px] lg:text-ink-2">
                      <span aria-hidden="true">{row.me.power}</span>
                      <span className="isg-sr">{row.me.powerLabel}</span>
                      {row.me.star ? <StarPlayerMark /> : null}
                    </span>
                  </div>
                </>
              ) : null}
            </div>
            <div className="contents lg:flex lg:min-w-0 lg:items-center lg:gap-6">
              {row.lineup?.type === "versus" ? (
                <span className="contents max-lg:hidden">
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
                <span className="caption flex-none text-ink-2 max-lg:order-last">{row.lineup.label}</span>
              ) : null}
            </div>
            <div className="flex-none tabular-nums lg:justify-self-end lg:text-right">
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
        <div id={panelId} className="mx-8 mb-8 lg:mx-16 lg:mb-12 lg:px-12 lg:pb-12" hidden={!open}>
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

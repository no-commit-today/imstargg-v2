import Link from "next/link";
import { BrawlerAvatar, GameImage, ResultBadge } from "@/ds/components";
import type { BattlePanel as Panel, PanelPlayer, PanelTeam } from "../_lib/battleRows";

/*
 * 펼친 전투(보드 `l-panel`): 결과형은 팀 카드 둘, 순위형(쇼다운)은 순위 카드. 디자인 시스템에 없는 조립이다(결정 기록 26장).
 * 처치 · 사망 · 피해량 열과 밴 줄은 응답에 없어 두지 않는다(데이터 공백 문서 1절).
 * 선수 이름 링크는 덮개(::after)가 줄 · 카드 전체를 누르는 자리로 만든다(보드 `.l-player__link::after`).
 * 한 쪽에 링크가 수십 개라 미리 받지 않는다(플레이어 상세는 요청 때 그리는 쪽이다).
 */

const DASH = (
  <span className="text-ink-3">
    <span aria-hidden="true">–</span>
    <span className="isg-sr">기록 없음</span>
  </span>
);

/** 행 면 위의 작은 표시(보드 `l-tag`): 행 안의 채운 칩은 `--control-bg` 로 채운다(README ResultBadge). */
export const TAG_CLASS = "label inline-flex h-20 flex-none items-center rounded-6 bg-(--control-bg) px-8 text-ink-2";

function PlayerLink({ p }: { p: PanelPlayer }) {
  return (
    <Link
      href={p.href}
      prefetch={false}
      className={`${p.me ? "data-strong" : "data"} truncate text-ink no-underline after:absolute after:inset-0 after:rounded-8 after:content-['']`}
    >
      {p.name}
    </Link>
  );
}

const TEAM_COLS = "grid grid-cols-[minmax(0,1fr)_40px] items-center gap-x-4 lg:grid-cols-[minmax(0,1fr)_40px_52px] lg:gap-x-8";

function TeamCard({ team, ranked }: { team: PanelTeam; ranked: boolean }) {
  const resultText = team.result === "win" ? "승리" : team.result === "loss" ? "패배" : team.result === "draw" ? "무승부" : null;
  return (
    <section
      className="grid gap-4 rounded-12 bg-surface px-4 py-8 [--control-bg:var(--fill)] lg:p-12"
      aria-label={resultText ? `${team.label} ${resultText}` : team.label}
    >
      <div className="flex min-h-24 items-center gap-8 px-4 lg:px-0">
        <h3 className="data-strong m-0">{team.label}</h3>
        {team.result ? <ResultBadge result={team.result} /> : null}
      </div>
      <div className={`${TEAM_COLS} label px-4 pt-4 text-ink-3 lg:px-8`} aria-hidden="true">
        <span>
          <span className="lg:hidden">플레이어</span>
          <span className="max-lg:hidden">플레이어 · 브롤러</span>
        </span>
        <span className="text-right max-lg:hidden">파워</span>
        <span className="text-right">{ranked ? "랭크" : "트로피"}</span>
      </div>
      <ul className="m-0 grid list-none p-0">
        {team.players.map((p) => (
          <li
            key={p.key}
            className={`${TEAM_COLS} relative min-h-48 rounded-8 p-4 data-me:bg-fill lg:min-h-52 lg:px-8`}
            data-me={p.me ? "" : undefined}
          >
            <div className="flex min-w-0 items-center gap-6 lg:gap-8">
              <BrawlerAvatar kind="pin" size={24} name={p.brawlerName} imageUrl={p.pinUrl} title={p.brawlerName} decorative />
              <div className="grid min-w-0">
                <PlayerLink p={p} />
                <span className="flex min-w-0 flex-nowrap items-center gap-4">
                  <span className="caption truncate text-ink-2">
                    {p.brawlerName}
                    <span className="lg:hidden">
                      {" · "}
                      <span className="isg-sr">파워 </span>
                      {p.power}
                    </span>
                  </span>
                  {p.star ? <span className={TAG_CLASS}>스타</span> : null}
                </span>
              </div>
            </div>
            <span className="data text-right tabular-nums max-lg:hidden">
              <span className="isg-sr">파워 </span>
              {p.power}
            </span>
            <span className="data flex justify-end text-right tabular-nums">
              {ranked ? (
                p.rank ? (
                  <GameImage className="object-contain" src={p.rank.iconUrl} alt={p.rank.name} title={p.rank.name} width={28} height={28} />
                ) : (
                  DASH
                )
              ) : p.trophies !== null ? (
                <>
                  <span className="isg-sr">트로피 </span>
                  {p.trophies}
                </>
              ) : (
                DASH
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function BattlePanelView({ panel }: { panel: Panel }) {
  if (panel.kind === "versus") {
    return (
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-[repeat(auto-fit,minmax(300px,1fr))] lg:gap-12">
        {panel.teams.map((team) => (
          <TeamCard key={team.label} team={team} ranked={panel.ranked} />
        ))}
      </div>
    );
  }
  return (
    <ol className="m-0 grid list-none grid-cols-2 gap-8 p-0 lg:grid-cols-5">
      {panel.cards.map((card) => (
        // 내 카드만 surface 면, 나머지는 행 면 위에 면 없이(테두리 없음, 결정 기록 66장 F20).
        <li key={card.rank} className="grid content-center gap-4 rounded-8 px-12 py-6 data-me:bg-surface" data-me={card.me ? "" : undefined}>
          {card.players.map((p, i) => (
            <div key={p.key} className="relative grid gap-4">
              <div className="flex min-w-0 items-center gap-6">
                <span className="label min-w-24 flex-none text-ink-2">{i === 0 ? `#${card.rank}` : null}</span>
                <BrawlerAvatar kind="pin" size={24} name={p.brawlerName} imageUrl={p.pinUrl} title={p.brawlerName} className="flex-none" decorative />
                <PlayerLink p={p} />
              </div>
              <div className="flex min-w-0 items-center justify-between gap-6 text-ink-2">
                <span className="caption truncate">
                  {p.brawlerName} · <span className="isg-sr">파워 </span>
                  {p.power}
                </span>
                {p.trophies !== null ? (
                  <span className="data inline-flex flex-none items-center gap-4 text-ink tabular-nums">
                    <GameImage className="object-contain" src="/assets/icon_trophy.webp" alt="" width={14} height={14} />
                    <span className="isg-sr">트로피 </span>
                    {p.trophies}
                  </span>
                ) : null}
              </div>
            </div>
          ))}
        </li>
      ))}
    </ol>
  );
}

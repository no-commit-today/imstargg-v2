import Link from "next/link";
import { BrawlerAvatar, GameImage, ResultBadge, StarPlayerMark } from "@/ds/components";
import { markListOpen } from "@/features/renewal/listOpen";
import type { BattlePanel as Panel, PanelPlayer, PanelTeam } from "../_lib/battleRows";

/*
 * 펼친 전투(보드 `l-panel`): 결과형은 팀 카드 둘, 순위형(쇼다운)은 순위 카드. 디자인 시스템에 없는 조립이다(결정 기록 `design-mockups/project/docs/DECISIONS.md` 26장).
 * K/D · 피해량 열은 그 전투에 값이 있을 때만, 밴 줄은 그 팀에 밴이 있을 때만 둔다('–' 로 채우지 않는다). 전투 유형으로 가르지 않는다
 * (설계 `docs/superpowers/specs/2026-12-26-battle-player-stats-design.md` 5 · 6절).
 * 선수 이름 링크는 덮개(::after)가 줄 · 카드 전체를 누르는 자리로 만든다(보드 `.l-player__link::after`).
 * 한 쪽에 링크가 수십 개라 미리 받지 않는다(플레이어 상세는 요청 때 그리는 쪽이다).
 */

const DASH = (
  <span className="text-ink-3">
    <span aria-hidden="true">–</span>
    <span className="isg-sr">기록 없음</span>
  </span>
);


function PlayerLink({ p }: { p: PanelPlayer }) {
  return (
    <Link
      href={p.href}
      prefetch={false}
      onNavigate={() => markListOpen("player", p.tag)}
      className={`${p.me ? "data-strong" : "data"} truncate text-ink no-underline after:absolute after:inset-0 after:rounded-8 after:content-['']`}
    >
      {p.name}
    </Link>
  );
}

const TEAM_COLS = "grid grid-cols-[minmax(0,1fr)_40px] items-center gap-x-4 md:grid-cols-[minmax(0,1fr)_40px_52px] md:gap-x-8";
const TEAM_COLS_WITH_STATS =
  "grid grid-cols-[minmax(0,1fr)_38px_40px_40px] items-center gap-x-4 md:grid-cols-[minmax(0,1fr)_40px_52px_60px_52px] md:gap-x-8";

/** K/D 칸과 피해량 칸. 낭독 글은 K/D 칸에 줄이지 않은 값으로 한 번만 둔다. */
function StatsCells({ p }: { p: PanelPlayer }) {
  if (!p.stats) {
    return (
      <>
        <span className="data text-right text-ink-3">
          <span aria-hidden="true">–</span>
          <span className="isg-sr">처치 · 사망 · 피해량 기록 없음</span>
        </span>
        <span className="data text-right text-ink-3" aria-hidden="true">
          –
        </span>
      </>
    );
  }
  const { kills, deaths, damage, damageCompact, damageRatio, spoken } = p.stats;
  return (
    <>
      <span className="data text-right tabular-nums">
        <span aria-hidden="true">{`${kills}/${deaths}`}</span>
        <span className="isg-sr">{spoken}</span>
      </span>
      <span className="data grid gap-3 text-right tabular-nums" aria-hidden="true">
        <span className="md:hidden">{damageCompact}</span>
        <span className="max-md:hidden">{damage}</span>
        {damageRatio !== null ? (
          // 내 줄은 줄의 면이 fill 이라 막대 바탕을 한 단계 진하게 한다.
          <span className={`h-4 overflow-hidden rounded-pill ${p.me ? "bg-fill-hover" : "bg-fill"}`} data-damage-bar="">
            <span className="block h-full rounded-pill bg-ink-3" style={{ width: `${damageRatio * 100}%` }} />
          </span>
        ) : null}
      </span>
    </>
  );
}

function TeamCard({ team, ranked, hasStats }: { team: PanelTeam; ranked: boolean; hasStats: boolean }) {
  const cols = hasStats ? TEAM_COLS_WITH_STATS : TEAM_COLS;
  const resultText = team.result === "victory" ? "승리" : team.result === "defeat" ? "패배" : team.result === "draw" ? "무승부" : null;
  return (
    <section
      className="grid gap-4 rounded-12 bg-surface px-4 py-8 [--control-bg:var(--fill)] md:p-12"
      aria-label={resultText ? `${team.label} ${resultText}` : team.label}
    >
      <div className="flex min-h-24 items-center gap-8 px-4 md:px-0">
        <h3 className="data-strong m-0">{team.label}</h3>
        {team.result ? <ResultBadge result={team.result} /> : null}
      </div>
      {team.bans.length > 0 ? (
        <div className="flex min-h-28 items-center gap-4 px-4 md:px-0">
          <span className="label text-ink-3">밴</span>
          {team.bans.map((b, i) => (
            <BrawlerAvatar key={i} type="pin" size={24} name={b.name} imageUrl={b.imageUrl} title={b.name} />
          ))}
        </div>
      ) : null}
      <div className={`${cols} label px-4 pt-4 text-ink-3 md:px-8`} aria-hidden="true">
        <span>
          <span className="md:hidden">플레이어</span>
          <span className="max-md:hidden">플레이어 · 브롤러</span>
        </span>
        <span className="text-right max-md:hidden">파워</span>
        {hasStats ? (
          <>
            <span className="text-right">K/D</span>
            <span className="text-right">
              <span className="md:hidden">피해</span>
              <span className="max-md:hidden">피해량</span>
            </span>
          </>
        ) : null}
        <span className="text-right">{ranked ? "랭크" : "트로피"}</span>
      </div>
      <ul className="m-0 grid list-none p-0">
        {team.players.map((p) => (
          <li
            key={p.key}
            className={`${cols} relative min-h-48 rounded-8 p-4 data-me:bg-fill md:min-h-52 md:px-8`}
            data-me={p.me ? "" : undefined}
          >
            <div className="flex min-w-0 items-center gap-6 md:gap-8">
              <BrawlerAvatar type="pin" size={24} name={p.brawlerName} imageUrl={p.pinUrl} title={p.brawlerName} decorative />
              <div className="grid min-w-0">
                <PlayerLink p={p} />
                <span className="flex min-w-0 flex-nowrap items-center gap-4">
                  <span className="caption truncate text-ink-2">
                    {p.brawlerName}
                    <span className="md:hidden">
                      {" · "}
                      <span className="isg-sr">파워 </span>
                      {p.power}
                    </span>
                  </span>
                  {p.star ? <StarPlayerMark /> : null}
                </span>
              </div>
            </div>
            <span className="data text-right tabular-nums max-md:hidden">
              <span className="isg-sr">파워 </span>
              {p.power}
            </span>
            {hasStats ? <StatsCells p={p} /> : null}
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
  if (panel.type === "versus") {
    // 열이 다섯이면 카드가 400 보다 좁을 때 이름 자리가 남지 않아 위아래로 쌓는다.
    const cards = panel.hasStats ? "md:grid-cols-[repeat(auto-fit,minmax(400px,1fr))]" : "md:grid-cols-[repeat(auto-fit,minmax(300px,1fr))]";
    return (
      <div className={`grid grid-cols-1 gap-8 md:gap-12 ${cards}`}>
        {panel.teams.map((team) => (
          <TeamCard key={team.label} team={team} ranked={panel.ranked} hasStats={panel.hasStats} />
        ))}
      </div>
    );
  }
  return (
    <ol className="m-0 grid list-none grid-cols-2 gap-8 p-0 md:grid-cols-5">
      {panel.cards.map((card) => (
        // 내 카드만 surface 면, 나머지는 행 면 위에 면 없이(테두리 없음, 결정 기록 66장 F20).
        <li key={card.rank} className="grid content-center gap-4 rounded-8 px-12 py-6 data-me:bg-surface" data-me={card.me ? "" : undefined}>
          {card.players.map((p, i) => (
            <div key={p.key} className="relative grid gap-4">
              <div className="flex min-w-0 items-center gap-6">
                <span className="label min-w-24 flex-none text-ink-2">{i === 0 ? `#${card.rank}` : null}</span>
                <BrawlerAvatar type="pin" size={24} name={p.brawlerName} imageUrl={p.pinUrl} title={p.brawlerName} className="flex-none" decorative />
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

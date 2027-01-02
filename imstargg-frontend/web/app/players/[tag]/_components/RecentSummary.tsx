import Link from "next/link";
import { BrawlerAvatar, Delta, GameImage } from "@/ds/components";
import { formatPercentInt, percentInt } from "@/lib/format";
import type { RecentSummaryView } from "../_lib/recentBattles";

/**
 * 최근 25전투 요약 카드(README RecentSummary, 보드 PlayerDesktop · PlayerMobile). 승률 도넛 · 많이 쓴 브롤러(744 이상) ·
 * 역할 막대. 유형 칩이 없어(백엔드에 유형 인자가 없다) 머리 줄은 늘 '최근 N전투 · W승 L패 · 트로피 +84' 다(N = 센 전투 수, 무승부가 있으면 'W승 D무 L패').
 * 승도 패도 없으면(모두 무승부) 도넛은 빈 고리다.
 */
export function RecentSummary({ view }: { view: RecentSummaryView }) {
  const pct = percentInt(view.winRate);
  const { record } = view;
  return (
    <section className="isg-card" aria-label="최근 25전투 요약">
      <div className="isg-card__body pt-16">
        <div className="isg-recent">
          <p className="isg-recent__title">
            {`최근 ${view.counted}전투 · `}
            <strong>{record}</strong>
            {view.trophyChange !== null ? (
              <>
                {" · 트로피 "}
                <Delta value={view.trophyChange} />
              </>
            ) : null}
          </p>
          <div className="isg-recent__body">
            <div
              className="isg-donut"
              role="img"
              aria-label={
                pct === null ? `최근 ${view.counted}전투, ${record}` : `최근 ${view.counted}전투 승률 ${pct}%, ${record}`
              }
            >
              <svg viewBox="0 0 36 36" aria-hidden="true">
                {pct === null ? (
                  <circle className="isg-donut__track" cx="18" cy="18" r="15.915" />
                ) : (
                  <>
                    <circle className="isg-donut__defeat" cx="18" cy="18" r="15.915" />
                    <circle className="isg-donut__victory" cx="18" cy="18" r="15.915" strokeDasharray={`${pct} ${100 - pct}`} />
                  </>
                )}
              </svg>
              <span className="isg-donut__pct" aria-hidden="true">
                {formatPercentInt(view.winRate)}
              </span>
            </div>
            {/* 많이 쓴 브롤러는 744 이상에만(README: 744 미만은 첫 화면에 방금 한 판이 들게 두지 않는다). */}
            <div className="isg-recent__group max-md:hidden">
              <p className="isg-recent__label">많이 쓴 브롤러</p>
              <ul className="isg-recent__tops">
                {view.tops.map((t) => (
                  <li key={t.id}>
                    <Link className="isg-recent__top" href={t.href} prefetch={false}>
                      <BrawlerAvatar size={24} name={t.name} rarity={t.rarity} imageUrl={t.portraitUrl} decorative />
                      <span>{t.name}</span>
                      <span>{t.winRate}</span>
                      <span>{t.record}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
            <div className="isg-recent__group">
              <p className="isg-recent__label">역할</p>
              <ul className="isg-rolebars" aria-label="역할별 전투 수">
                {view.roles.map((r) => (
                  <li key={r.role} className="isg-rolebar" title={`${r.name} ${r.count}전투`}>
                    <span className="isg-rolebar__track">
                      <span className="isg-rolebar__fill" style={{ height: `${r.percent}%` }} />
                    </span>
                    <GameImage className="isg-mark isg-rolebar__icon" src={r.iconUrl} alt="" />
                    <span className="isg-rolebar__count" aria-hidden="true">
                      {r.count}
                    </span>
                    <span className="isg-sr">
                      {r.name} {r.count}전투
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

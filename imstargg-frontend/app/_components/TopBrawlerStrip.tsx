import Link from "next/link";
import { BrawlerAvatar, LinkPending, TierBadge } from "@/ds/components";
import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import type { TopBrawler } from "@/domains/statistics/brawlerRows";
import { formatPercent } from "@/lib/format";
import { routes } from "@/lib/routes";
import { HomeStrip } from "./HomeStrip";

/** 이번 패치 티어 상위. 여섯을 넣고 744 미만에서는 CSS 가 셋만 보인다. */
export function TopBrawlerStrip({ topBrawlers }: { topBrawlers: readonly TopBrawler[] }) {
  return (
    <HomeStrip id="home-top-brawlers" title="이번 패치 티어 상위" href={routes.brawlers()} more="브롤러 전체">
      <ul className="isg-best" role="list">
        {topBrawlers.map(({ brawler, tier, winRate }) => (
          <li key={brawler.id}>
            <Link className="isg-best__card" href={routes.brawler(brawler.id)} prefetch={false}>
              <BrawlerAvatar name={brawler.name} imageUrl={brawler.portraitImageUrl} rarity={brawlerRarityKey(brawler.rarity)} decorative />
              <span className="isg-best__name">{brawler.name}</span>
              <span className="isg-best__stat">
                <TierBadge tier={tier} size="sm" />
                <span>
                  <span className="isg-sr">승률 </span>
                  {formatPercent(winRate)}
                </span>
              </span>
              <LinkPending />
            </Link>
          </li>
        ))}
      </ul>
    </HomeStrip>
  );
}

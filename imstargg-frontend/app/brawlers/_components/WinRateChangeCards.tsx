import { BrawlerAvatar, Card, TopList, TopListRow } from "@/ds/components";
import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import type { WinRateChange } from "@/domains/statistics/winRateChange";
import { routes } from "@/lib/routes";

const DIRECTIONS = {
  up: { title: "지난 패치보다 오른 브롤러", sign: "+", verb: "올랐어요" },
  down: { title: "지난 패치보다 내린 브롤러", sign: "−", verb: "내렸어요" },
} as const;

function ChangeCard({ direction, changes }: { direction: keyof typeof DIRECTIONS; changes: readonly WinRateChange[] }) {
  const { title, sign, verb } = DIRECTIONS[direction];
  return (
    <Card title={title} headingLevel={2} flush>
      <TopList plain>
        {changes.map(({ brawler, previous, current, diff }) => {
          const points = `${Math.abs(diff).toFixed(1)}%p`;
          return (
            <TopListRow
              key={brawler.id}
              href={routes.brawler(brawler.id)}
              label={brawler.name}
              // 표의 행 링크와 같이 미리 받지 않는다: 상세는 첫 요청 때 만든다.
              prefetch={false}
              avatar={<BrawlerAvatar name={brawler.name} rarity={brawlerRarityKey(brawler.rarity)} imageUrl={brawler.portraitImageUrl} decorative />}
              name={brawler.name}
              sub={`승률 ${previous.toFixed(1)}% → ${current.toFixed(1)}%`}
              direction={direction}
              value={
                <>
                  <span aria-hidden="true">
                    {sign}
                    {points}
                  </span>
                  <span className="isg-sr">
                    {points} {verb}
                  </span>
                </>
              }
            />
          );
        })}
      </TopList>
    </Card>
  );
}

/** 옆 칸의 두 카드(README TopList). 견줄 브롤러가 없는 쪽은 카드를 두지 않는다. */
export function WinRateChangeCards({ up, down }: { up: readonly WinRateChange[]; down: readonly WinRateChange[] }) {
  return (
    <>
      {up.length > 0 ? <ChangeCard direction="up" changes={up} /> : null}
      {down.length > 0 ? <ChangeCard direction="down" changes={down} /> : null}
    </>
  );
}

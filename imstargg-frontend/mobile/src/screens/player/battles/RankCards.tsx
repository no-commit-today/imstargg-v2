import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { BattleTeams, TeamPlayer } from "@/domains/battle/teams";
import { formatNumber } from "@/lib/format";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { GameImage } from "~/ds/GameImage";
import { Text } from "~/ds/Text";
import { colors, radius, space } from "~/ds/tokens";
import { playerLabel, spokenTrophies } from "./battleRows";
import { BrawlerPower, PlayerLine } from "./PlayerLine";

type Ranks = Extract<BattleTeams, { type: "rank" }>["ranks"];

/** 핀 24 · 사이 4 · 작은 줄 18. */
const LINE = 46;

/** 순위형 전투의 순위마다 카드 하나. 두 칸으로 놓고, 내 카드만 면이 있다. */
export function RankCards({ ranks, onPressPlayer }: { ranks: Ranks; onPressPlayer: (tag: string) => void }): ReactNode {
  const pairs = ranks.flatMap((_, i) => (i % 2 === 0 ? [ranks.slice(i, i + 2)] : []));
  return (
    <View style={styles.cards}>
      {pairs.map((pair) => (
        <View key={pair[0]!.rank} style={styles.pair}>
          {pair.map(({ rank, me, players }) => (
            // 면이 없는 카드는 안드로이드가 만들지 않아, 읽기 도구가 나란한 두 카드의 사람을 번갈아 읽는다
            <View key={rank} collapsable={false} style={[styles.card, me && styles.mine]}>
              {players.map((one, i) => (
                <PlayerLine
                  key={`${one.player.tag}-${i}`}
                  label={playerLabel(one, { rank, last: one.player.brawler.trophies === null ? null : spokenTrophies(one.player) })}
                  me={one.me}
                  onPress={() => onPressPlayer(one.player.tag)}
                  height={LINE}
                  style={styles.player}
                >
                  <Player {...one} rank={i === 0 ? rank : null} />
                </PlayerLine>
              ))}
            </View>
          ))}
          {pair.length === 1 ? <View style={styles.card} /> : null}
        </View>
      ))}
    </View>
  );
}

function Player({ player, me, rank }: TeamPlayer & { /** 카드의 첫 사람에만 준다. */ rank: number | null }) {
  const { brawler, trophies } = player.brawler;
  return (
    <>
      <View style={styles.top}>
        <View style={styles.rank}>{rank === null ? null : <Text type="label" color="ink-2">{`#${rank}`}</Text>}</View>
        <BrawlerAvatar decorative type="pin" size={24} name={brawler?.name ?? ""} imageUrl={brawler?.pinImageUrl} />
        <Text type={me ? "data-strong" : "data"} lines={1} style={styles.shrink}>{player.name}</Text>
      </View>
      <View style={styles.sub}>
        <BrawlerPower brawler={player.brawler} />
        {trophies === null ? null : (
          <View style={styles.trophies}>
            <GameImage src="/assets/icon_trophy.webp" style={styles.trophy} />
            <Text type="data">{formatNumber(trophies)}</Text>
          </View>
        )}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  cards: { gap: space[8] },
  pair: { flexDirection: "row", gap: space[8] },
  card: { flex: 1, justifyContent: "center", gap: space[4], paddingVertical: space[6], paddingHorizontal: space[12], borderRadius: radius[8] },
  mine: { backgroundColor: colors.surface },
  player: { gap: space[4], borderRadius: radius[4] },
  top: { flexDirection: "row", alignItems: "center", gap: space[6] },
  rank: { minWidth: 24 },
  // 트로피가 없어도 줄의 높이가 같다
  sub: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space[6], minHeight: 18 },
  trophies: { flexDirection: "row", alignItems: "center", gap: space[4] },
  trophy: { width: 14, height: 14 },
  shrink: { flexShrink: 1 },
});

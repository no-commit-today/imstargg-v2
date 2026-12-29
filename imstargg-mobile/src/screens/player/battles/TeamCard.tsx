import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { BattleTeam, TeamPlayer } from "@/domains/battle/teams";
import { rankedRankImagePath } from "@/domains/enums/rankedRank";
import { formatCompactNumber, formatNumber } from "@/lib/format";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { useFontScale } from "~/ds/fontScale";
import { GameImage } from "~/ds/GameImage";
import { columnWidth } from "~/ds/table/columns";
import { Text } from "~/ds/Text";
import { colors, radius, space } from "~/ds/tokens";
import { playerLabel, RESULT_NAMES, spokenRank, spokenTrophies } from "./battleRows";
import { BrawlerPower, PlayerLine } from "./PlayerLine";
import { ResultText } from "./ResultText";
import { StarPlayerMark } from "./StarPlayerMark";

/** 숫자 열. 가장 긴 글은 '15/10' · '99.9K' · '2,345' 다. */
const KD_WIDTH = { base: 38, text: 38, gap: 0 };
const DAMAGE_WIDTH = { base: 40, text: 37, gap: 2 };
const LAST_WIDTH = { base: 40, text: 37, gap: 2 };

const LINE = 48;

type Props = {
  name: "우리 팀" | "상대 팀";
  team: BattleTeam;
  /** 경쟁전은 끝 열이 트로피 대신 랭크다. */
  ranked: boolean;
  /** 두 팀에 한 명이라도 전투 수치가 있다. */
  hasStats: boolean;
  onPressPlayer: (tag: string) => void;
};

/** 결과형 전투의 한 팀. */
export function TeamCard({ name, team: { result, players, bannedBrawlers }, ranked, hasStats, onPressPlayer }: Props): ReactNode {
  return (
    <View style={styles.card}>
      <View accessible role="heading" aria-label={result ? `${name} ${RESULT_NAMES[result]}` : name} style={styles.head}>
        <Text type="data-strong">{name}</Text>
        {result ? <ResultText result={{ type: result }} /> : null}
      </View>
      {bannedBrawlers.length > 0 ? (
        <View accessible role="img" aria-label={`밴 ${bannedBrawlers.map((brawler) => brawler.name).join(", ")}`} style={styles.bans}>
          <Text type="label" color="ink-3">밴</Text>
          {bannedBrawlers.map((brawler, i) => (
            <BrawlerAvatar key={i} decorative type="pin" size={24} name={brawler.name} imageUrl={brawler.pinImageUrl} />
          ))}
        </View>
      ) : null}
      {/* 줄의 문장이 값마다 이름을 붙여 읽는다 */}
      <View aria-hidden collapsable={false} style={styles.titles}>
        <Columns name={<Title>플레이어</Title>} stats={hasStats ? [<Title key="kd">K/D</Title>, <Title key="damage">피해</Title>] : null} last={<Title>{ranked ? "랭크" : "트로피"}</Title>} />
      </View>
      <View>
        {players.map((one, i) => (
          <PlayerLine
            key={`${one.player.tag}-${i}`}
            label={playerLabel(one, { statsShown: hasStats, last: ranked ? spokenRank(one.player) : spokenTrophies(one.player) })}
            me={one.me}
            onPress={() => onPressPlayer(one.player.tag)}
            height={LINE}
            style={[styles.line, one.me && styles.mine]}
          >
            <Columns name={<Who {...one} />} stats={hasStats ? statsCells(one) : null} last={ranked ? <Rank {...one} /> : <Trophies {...one} />} />
          </PlayerLine>
        ))}
      </View>
    </View>
  );
}

/** 이름 · K/D · 피해 · 끝 열. 제목 줄과 사람 줄이 함께 쓴다. */
function Columns({ name, stats, last }: { name: ReactNode; stats: readonly [kd: ReactNode, damage: ReactNode] | null; last: ReactNode }) {
  const scale = useFontScale();
  return (
    <>
      <View style={styles.name}>{name}</View>
      {stats ? (
        <>
          <View style={[styles.number, { width: columnWidth(KD_WIDTH, scale) }]}>{stats[0]}</View>
          <View style={[styles.number, { width: columnWidth(DAMAGE_WIDTH, scale) }]}>{stats[1]}</View>
        </>
      ) : null}
      <View style={[styles.number, { width: columnWidth(LAST_WIDTH, scale) }]}>{last}</View>
    </>
  );
}

const Title = ({ children }: { children: string }) => <Text type="label" color="ink-3">{children}</Text>;
/** 없는 값. */
const Dash = () => <Text type="data" color="ink-3">–</Text>;

function Who({ player, me, star }: TeamPlayer) {
  const { brawler } = player.brawler;
  return (
    <View style={styles.who}>
      <BrawlerAvatar decorative type="pin" size={24} name={brawler?.name ?? ""} imageUrl={brawler?.pinImageUrl} />
      <View style={styles.texts}>
        <Text type={me ? "data-strong" : "data"} lines={1}>{player.name}</Text>
        <View style={styles.sub}>
          <BrawlerPower brawler={player.brawler} />
          {star ? <StarPlayerMark /> : null}
        </View>
      </View>
    </View>
  );
}

function statsCells({ player: { stats }, damageRatio, me }: TeamPlayer): readonly [kd: ReactNode, damage: ReactNode] {
  if (!stats) return [<Dash key="kd" />, <Dash key="damage" />];
  return [
    <Text key="kd" type="data">{`${stats.kills}/${stats.deaths}`}</Text>,
    <View key="damage" style={styles.damage}>
      <Text type="data" align="right">{formatCompactNumber(stats.damageDealt)}</Text>
      {damageRatio === null ? null : (
        <View testID="damage-bar" style={[styles.bar, me && styles.myBar]}>
          <View style={[styles.filled, { width: `${damageRatio * 100}%` }]} />
        </View>
      )}
    </View>,
  ];
}

function Trophies({ player: { brawler: { trophies } } }: TeamPlayer) {
  return trophies === null ? <Dash /> : <Text type="data">{formatNumber(trophies)}</Text>;
}

function Rank({ player: { rankedRank } }: TeamPlayer) {
  return rankedRank ? <GameImage src={rankedRankImagePath(rankedRank)} style={styles.rank} /> : <Dash />;
}

const columns = { flexDirection: "row", alignItems: "center", gap: space[4] } as const;

const styles = StyleSheet.create({
  card: { gap: space[4], paddingVertical: space[8], paddingHorizontal: space[4], borderRadius: radius[12], backgroundColor: colors.surface },
  head: { flexDirection: "row", alignItems: "center", gap: space[8], minHeight: 24, paddingHorizontal: space[4] },
  bans: { flexDirection: "row", alignItems: "center", gap: space[4], minHeight: 28, paddingHorizontal: space[4] },
  titles: { ...columns, paddingTop: space[4], paddingHorizontal: space[4] },
  line: { ...columns, minHeight: LINE, padding: space[4], borderRadius: radius[8] },
  mine: { backgroundColor: colors.fill },
  name: { flex: 1, minWidth: 0 },
  number: { alignItems: "flex-end" },
  who: { flexDirection: "row", alignItems: "center", gap: space[6] },
  texts: { flex: 1, minWidth: 0 },
  sub: { flexDirection: "row", alignItems: "center", gap: space[4] },
  damage: { alignSelf: "stretch", gap: 3 },
  bar: { height: 4, overflow: "hidden", borderRadius: radius.pill, backgroundColor: colors.fill },
  // 내 줄은 면이 fill 이다
  myBar: { backgroundColor: colors["fill-hover"] },
  filled: { height: "100%", borderRadius: radius.pill, backgroundColor: colors["ink-3"] },
  rank: { width: 26, height: 26 },
});

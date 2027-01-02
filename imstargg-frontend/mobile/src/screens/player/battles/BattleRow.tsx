import { memo, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { BattlePlayerStats } from "@/domains/battle/model";
import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import { formatCompactNumber } from "@/lib/format";
import { formatRelativeTime } from "@/lib/time";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { Chip } from "~/ds/Chip";
import { Delta } from "~/ds/Delta";
import { Icon } from "~/ds/Icon";
import { Reveal, Turn } from "~/ds/motion";
import { Surface } from "~/ds/Surface";
import { Text } from "~/ds/Text";
import { colors, radius, sizes, space } from "~/ds/tokens";
import { battleLabel, type BattleRowItem } from "./battleRows";
import { RankCards } from "./RankCards";
import { ResultText } from "./ResultText";
import { StarPlayerMark } from "./StarPlayerMark";
import { TeamCard } from "./TeamCard";

type Props = {
  item: BattleRowItem;
  /** 몇 분 전을 세는 기준. */
  now: number;
  /** 목록이 화면 밖의 줄을 떼어 내므로 펼친 상태는 화면이 가진다. */
  open: boolean;
  onToggle: (key: string) => void;
  onPressPlayer: (tag: string) => void;
};

/** 전투 한 줄. 줄 어디를 눌러도 펼친다. 펼친 안쪽에 다른 플레이어로 가는 링크가 있어 버튼의 형제로 둔다. */
export const BattleRow = memo(function BattleRow({ item, now, open, onToggle, onPressPlayer }: Props): ReactNode {
  const { result, teams } = item.mine;
  const timeAgo = formatRelativeTime(item.battle.battleTime, now);
  const label = battleLabel(item, timeAgo);
  return (
    // 결과 색 면 위의 칩은 흰색이다
    <Surface name="canvas">
      <View testID="battle" style={[styles.battle, result?.type === "victory" && styles.victory, result?.type === "defeat" && styles.defeat]}>
        {teams ? (
          <Pressable role="button" aria-label={label} aria-expanded={open} onPress={() => onToggle(item.key)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <Lines item={item} timeAgo={timeAgo} />
            <View style={styles.toggle}>
              <Turn on={open}>
                <Icon name="chevron-down" color={colors["ink-2"]} />
              </Turn>
            </View>
          </Pressable>
        ) : (
          <View accessible aria-label={label} style={styles.row}>
            <Lines item={item} timeAgo={timeAgo} />
            <View style={styles.toggle} />
          </View>
        )}
        {teams && open ? (
          <View testID="battle-detail" style={styles.detail}>
            <Reveal>
              {teams.type === "rank" ? (
                <RankCards ranks={teams.ranks} onPressPlayer={onPressPlayer} />
              ) : (
                <View style={styles.teams}>
                  {([["우리 팀", teams.myTeam], ["상대 팀", teams.enemyTeam]] as const).map(([name, team]) => (
                    <TeamCard key={name} name={name} team={team} ranked={item.battle.type === "SOLO_RANKED"} hasStats={teams.hasStats} onPressPlayer={onPressPlayer} />
                  ))}
                </View>
              )}
            </Reveal>
          </View>
        ) : null}
      </View>
    </Surface>
  );
});

function Lines({ item: { battle, mine: { result, me }, mode, type, trophyChange, teamCount }, timeAgo }: { item: BattleRowItem; timeAgo: string }) {
  const brawler = me?.player.brawler.brawler;
  return (
    <View style={styles.lines}>
      <View style={styles.first}>
        {result ? <ResultText result={result} /> : null}
        <View style={styles.names}>
          <Text type="body-compact-strong" lines={1} style={styles.mode}>{mode}</Text>
          {battle.event ? <Text type="caption" color="ink-2" lines={1} style={styles.map}>{battle.event.mapName}</Text> : null}
        </View>
        {type ? <Chip>{type}</Chip> : null}
        <Text type="caption" color="ink-2" lines={1} style={styles.time}>{timeAgo}</Text>
      </View>
      <View style={styles.second}>
        {me && brawler ? (
          <>
            <BrawlerAvatar decorative size={24} name={brawler.name} rarity={brawlerRarityKey(brawler.rarity)} imageUrl={brawler.portraitImageUrl} />
            <Text type="data-strong">{`P${me.player.brawler.power}`}</Text>
            {me.star ? <StarPlayerMark /> : null}
          </>
        ) : null}
        {trophyChange === null ? <Text type="data" color="ink-3">–</Text> : <Delta value={trophyChange} />}
        {me?.player.stats ? <Stats {...me.player.stats} /> : null}
        {teamCount ? <Text type="data" color="ink-2">{teamCount}</Text> : null}
      </View>
    </View>
  );
}

function Stats({ kills, deaths, damageDealt }: BattlePlayerStats) {
  return (
    <>
      <View style={styles.stat}>
        <Icon name="swords" size={14} color={colors["ink-3"]} />
        <Text type="data">{`${kills}/${deaths}`}</Text>
      </View>
      <View style={styles.stat}>
        <Icon name="flame" size={14} color={colors["ink-3"]} />
        <Text type="data">{formatCompactNumber(damageDealt)}</Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  battle: { borderRadius: radius[12], backgroundColor: colors.fill },
  victory: { backgroundColor: colors["victory-row"] },
  defeat: { backgroundColor: colors["defeat-row"] },
  row: { flexDirection: "row", alignItems: "center", gap: space[8], minHeight: 64, paddingVertical: space[6], paddingHorizontal: space[12], borderRadius: radius[12] },
  pressed: { backgroundColor: colors["surface-hover"] },
  toggle: { alignItems: "center", justifyContent: "center", width: sizes["control-h"], height: sizes["control-h"] },
  lines: { flex: 1, minWidth: 0, gap: space[4] },
  first: { flexDirection: "row", alignItems: "center", gap: space[6] },
  // 맵과 나란히 줄이면 조금만 모자라도 모드 이름의 끝이 … 가 된다. 이 상자를 다 쓸 때까지 줄지 않게 묶는다
  names: { flexDirection: "row", alignItems: "center", flexShrink: 1, gap: space[6] },
  mode: { flexShrink: 0, maxWidth: "100%" },
  map: { flexShrink: 1 },
  // 기기의 글자는 저절로 줄지 않는다. 미리보기도 같게 한다
  time: { flexShrink: 0, marginLeft: "auto" },
  second: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: space[6], rowGap: space[2] },
  stat: { flexDirection: "row", alignItems: "center", gap: space[2] },
  detail: { marginHorizontal: space[8], marginBottom: space[8] },
  teams: { gap: space[8] },
});

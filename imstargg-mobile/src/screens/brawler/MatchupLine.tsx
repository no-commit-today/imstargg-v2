import { useRouter } from "expo-router";
import { memo, type ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import type { Brawler } from "@/domains/brawler/model";
import { brawlerRarityKey } from "@/domains/brawler/rarityKey";
import type { MatchupRow } from "@/domains/statistics/matchupRows";
import { formatNumber, formatPercent } from "@/lib/format";
import { routes } from "@/lib/routes";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { useFontScale } from "~/ds/fontScale";
import { useColors } from "~/ds/Surface";
import { NameCell, NumberCell } from "~/ds/table/cells";
import type { TableColumn } from "~/ds/table/columns";
import { TableRow } from "~/ds/table/TableRow";
import { Text } from "~/ds/Text";
import { radius, sizes, space, textStyles } from "~/ds/tokens";
import { touchSlop } from "~/ds/touch";
import { matchupLabel, type MatchupColumn } from "./matchupView";

/** 초상만 든 자리의 크기. */
const MEMBER = { width: 52, height: sizes["avatar-32"] + 2 * space[6] };

type Props = {
  columns: readonly TableColumn<MatchupColumn>[];
  row: MatchupRow;
  dim?: boolean;
  last?: boolean;
  /** 두 명의 초상 아래에 이름을 적는다. */
  named?: boolean;
};

/** 상대나 조합의 한 줄. 한 명이면 줄 전체가 그 브롤러로 가고, 두 명이면 갈 곳이 둘이라 초상마다 간다. */
export const MatchupLine = memo(function MatchupLine({ columns, row, dim, last, named = false }: Props): ReactNode {
  const router = useRouter();
  const scale = useFontScale();
  const { members, winRate, battleCount } = row;
  const open = (id: number) => router.navigate(routes.brawler(id));
  const numbers = {
    winRate: <NumberCell strong>{formatPercent(winRate)}</NumberCell>,
    battles: <NumberCell>{formatNumber(battleCount)}</NumberCell>,
  };
  const [one, other] = members;
  if (one && !other) {
    const rate = columns.find(({ key }) => key === "winRate")!.title;
    return (
      <TableRow
        columns={columns}
        label={matchupLabel(row, rate)}
        onPress={() => open(one.id)}
        dim={dim}
        last={last}
        cells={{ name: <NameCell leading={<Portrait brawler={one} />} name={one.name} />, ...numbers }}
      />
    );
  }
  return (
    <TableRow
      columns={columns}
      dim={dim}
      last={last}
      height={named ? MEMBER.height + space[2] + textStyles.caption.lineHeight * scale : undefined}
      cells={{
        name: (
          <View style={styles.members}>
            {members.map((member) => <Member key={member.id} brawler={member} named={named} onPress={() => open(member.id)} />)}
          </View>
        ),
        ...numbers,
      }}
    />
  );
});

const Portrait = ({ brawler: { name, rarity, portraitImageUrl } }: { brawler: Brawler }) => (
  <BrawlerAvatar decorative name={name} rarity={brawlerRarityKey(rarity)} imageUrl={portraitImageUrl} />
);

type MemberProps = { brawler: Brawler; named: boolean; onPress: () => void };

function Member({ brawler, named, onPress }: MemberProps) {
  const pressedBg = useColors()["surface-hover"];
  return (
    <Pressable
      role="link"
      aria-label={brawler.name}
      onPress={onPress}
      // 이름까지 든 자리는 이미 넉넉하다
      hitSlop={named ? undefined : touchSlop(MEMBER)}
      style={({ pressed }) => [styles.member, pressed && { backgroundColor: pressedBg }]}
    >
      <Portrait brawler={brawler} />
      {named ? <Text type="caption" lines={1}>{brawler.name}</Text> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  members: { flexDirection: "row", alignSelf: "stretch", gap: space[12] },
  member: { flexShrink: 1, gap: space[2], minWidth: MEMBER.width, paddingVertical: space[6], borderRadius: radius[8] },
});

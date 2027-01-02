import { useRef, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, View, type HostInstance } from "react-native";
import type { BrawlerRole } from "@/domains/brawler/dto";
import { roleIconUrl, roleLabel } from "@/domains/brawler/labels";
import type { RoleTotal } from "@/features/owned-brawlers/ownedRows";
import { formatNumber, formatPercent } from "@/lib/format";
import { GameImage } from "~/ds/GameImage";
import { Icon } from "~/ds/Icon";
import { PressScale, Reveal, Turn, useDelayed } from "~/ds/motion";
import { moveReader } from "~/ds/moveReader";
import { useColors } from "~/ds/Surface";
import { Text } from "~/ds/Text";
import { motion, radius, space } from "~/ds/tokens";

type Props = {
  /** 전체와 일곱 역할. 놓는 차례다. */
  totals: readonly RoleTotal[];
  /** null 은 전체. */
  value: BrawlerRole | null;
  onValueChange: (value: BrawlerRole | null) => void;
  /** 다른 시즌을 받는 동안. */
  busy: boolean;
};

const battlesOf = ({ battles }: RoleTotal) => `${formatNumber(battles)}전투`;
const rateOf = ({ winRate }: RoleTotal) => (winRate === null ? null : formatPercent(winRate));
const spoken = (total: RoleTotal) => `승률 ${rateOf(total) ?? "기록 없음"}, ${battlesOf(total)}`;

/** 역할마다의 승률과 전투 수로 거른다. 고른 역할 한 줄로 접혀 있고, 누르면 여덟 칸이 펼쳐진다. */
export function RoleFilter({ totals, value, onValueChange, busy }: Props): ReactNode {
  const colors = useColors();
  const line = useRef<HostInstance>(null);
  const [open, setOpen] = useState(false);
  const waiting = useDelayed(busy, motion["delay-busy"]);
  const current = totals.find(({ role }) => role === value)!;
  const name = value ? roleLabel(value) : "전체 역할";
  const choose = (role: BrawlerRole | null) => {
    setOpen(false);
    if (role !== value) onValueChange(role);
    // 누른 칸은 사라진다
    moveReader(line);
  };
  return (
    <View style={styles.filter}>
      <Pressable
        ref={line}
        role="button"
        aria-label={`역할, ${name}, ${spoken(current)}`}
        aria-expanded={open}
        onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.line, { backgroundColor: colors[pressed ? "surface-hover" : "surface"] }]}
      >
        <Text type="body-compact-strong" lines={1} style={styles.name}>{name}</Text>
        <Text type="metric-xs" color={waiting ? "ink-3" : "ink"}>{rateOf(current) ?? "–"}</Text>
        <Text type="caption" color={waiting ? "ink-3" : "ink-2"}>{battlesOf(current)}</Text>
        <Turn on={open}>
          <Icon name="chevron-down" color={colors["ink-2"]} />
        </Turn>
      </Pressable>
      {open ? (
        <Reveal>
          <View role="radiogroup" aria-label="역할" collapsable={false} style={styles.cells}>
            {totals.map((total) => (
              <RoleCell key={total.role ?? "all"} total={total} checked={total.role === value} waiting={waiting} onPress={() => choose(total.role)} />
            ))}
          </View>
        </Reveal>
      ) : null}
    </View>
  );
}

type RoleCellProps = { total: RoleTotal; checked: boolean; waiting: boolean; onPress: () => void };

function RoleCell({ total, checked, waiting, onPress }: RoleCellProps) {
  const colors = useColors();
  const { role } = total;
  const name = role ? roleLabel(role) : "전체";
  return (
    <Pressable role="radio" aria-label={`${name}, ${spoken(total)}`} aria-checked={checked} onPress={onPress} style={styles.cell}>
      {({ pressed }) => (
        <PressScale pressed={pressed} style={[styles.face, { backgroundColor: colors[checked ? "ink" : pressed ? "fill-hover" : "control-bg"] }]}>
          {role ? <GameImage src={roleIconUrl(role)} tint={checked ? colors["on-ink"] : undefined} style={styles.icon} /> : null}
          <Text type="label" color={checked ? "on-ink" : "ink-2"} lines={1} maxScale={1.25}>{name}</Text>
          <Text type="metric-xs" color={checked ? "on-ink" : waiting ? "ink-3" : "ink"}>{rateOf(total) ?? "–"}</Text>
          <Text type="caption" color={checked ? "on-ink" : "ink-3"}>{battlesOf(total)}</Text>
        </PressScale>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  filter: { gap: space[8] },
  line: { flexDirection: "row", alignItems: "center", gap: space[8], height: 48, paddingLeft: space[16], paddingRight: space[12], borderRadius: radius[12] },
  name: { flex: 1 },
  cells: { flexDirection: "row", flexWrap: "wrap", gap: space[8] },
  // 한 줄에 다섯은 들지 않고, 넷이 남는 폭을 똑같이 나눈다
  cell: { flexBasis: "22%", flexGrow: 1 },
  // 그림이 없는 '전체' 도 이름과 숫자가 옆 칸과 같은 줄에 선다. 좌우가 4 이거나 이름이 1.25배보다 크면 폭 360 에서 '대미지 딜러' 가 들지 않는다
  face: { flexGrow: 1, alignItems: "center", justifyContent: "flex-end", gap: space[2], paddingVertical: space[8], paddingHorizontal: space[2], borderRadius: radius[12] },
  icon: { width: 24, height: 24, marginBottom: space[2] },
});

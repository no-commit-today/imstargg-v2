import { StyleSheet, View } from "react-native";
import { Text } from "./Text";
import { radius, tierColors } from "./tokens";

export type Tier = keyof typeof tierColors;

const SIZES = {
  20: { type: "badge-small", corner: radius[4] },
  24: { type: "tier", corner: radius[6] },
  26: { type: "badge", corner: radius[6] },
} as const;
const RANK_TIERS = { 1: "S", 2: "A", 3: "B" } as const;

type Props = { tier: Tier | null | undefined; size?: 20 | 24 } | { rank: keyof typeof RANK_TIERS };

/** 티어 S–D 나 순위 1–3 을 글자 하나로 보이는 배지. 티어가 없으면 그리지 않는다. */
export function TierBadge(props: Props) {
  if ("rank" in props) return <Badge tone={RANK_TIERS[props.rank]} size={26} letter={String(props.rank)} label={`${props.rank}위`} />;
  const { tier, size = 24 } = props;
  return tier ? <Badge tone={tier} size={size} letter={tier} label={`티어 ${tier}`} /> : null;
}

function Badge({ tone, size, letter, label }: { tone: Tier; size: keyof typeof SIZES; letter: string; label: string }) {
  const { type, corner } = SIZES[size];
  const color = tierColors[tone];
  const paint = "bg" in color ? { backgroundColor: color.bg } : { borderWidth: 1, borderStyle: "dashed" as const, borderColor: color.line };
  // 기운 칸의 양 끝이 상자 폭 안에 든다: 높이 ÷ 2 × tan 8°
  const inset = size * 0.0703;
  return (
    <View accessible role="img" aria-label={label} style={[styles.box, { width: size, height: size }]}>
      <View style={[styles.plate, { left: inset, right: inset, borderRadius: corner }, paint]} />
      <Text type={type} ink={color.ink} fixed>{letter}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: "center", justifyContent: "center" },
  /** 글자는 곧게 두고 뒤의 칸만 기울인다. */
  plate: { position: "absolute", top: 0, bottom: 0, transform: [{ skewX: "-8deg" }] },
});

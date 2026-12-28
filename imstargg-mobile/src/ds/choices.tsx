import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import { PressScale } from "./motion";
import { useColors } from "./Surface";
import { Text } from "./Text";
import { radius, sizes, space } from "./tokens";
import { touchSlop } from "./touch";

export type ChoiceOption<V extends string> = { value: V; label: string };

type ChoicesProps<V extends string> = {
  /** 묶음의 이름. 화면에는 쓰지 않고 읽어 준다. */
  label: string;
  options: readonly ChoiceOption<V>[];
  /** 고른 칸을 다시 누르면 부르지 않는다. */
  onValueChange: (value: V) => void;
};

/** 둘이나 셋 가운데 하나를 고르는 칸 묶음. */
export function SegmentedControl<V extends string>({
  label,
  value,
  options,
  onValueChange,
  fill = false,
}: ChoicesProps<V> & {
  value: V;
  /** 줄의 폭을 채우고 칸을 똑같이 나눈다. */
  fill?: boolean;
}) {
  const colors = useColors();
  return (
    // 안드로이드는 바탕색만 있는 View 를 만들되 고르는 칸을 그 안이 아니라 옆에 붙인다
    <View
      role="radiogroup"
      aria-label={label}
      collapsable={false}
      style={[styles.track, fill && styles.fill, { backgroundColor: colors["control-bg"] }]}
    >
      {options.map((option) => (
        <Choice
          key={option.value}
          label={option.label}
          checked={option.value === value}
          onSelect={() => onValueChange(option.value)}
          style={fill ? styles.evenSegment : styles.segment}
          faceStyle={styles.segmentFace}
        />
      ))}
    </View>
  );
}

/** 넷 이상을 늘 펼쳐 두고 하나를 고르는 칩. 넘치면 다음 줄로 내려간다. */
export function FilterChips<V extends string>({
  label,
  value,
  options,
  onValueChange,
}: ChoicesProps<V> & {
  /** 비어 있으면 아직 고르지 않은 것이다. */
  value: V | "";
}) {
  const colors = useColors();
  return (
    // 안드로이드는 바탕이 없는 View 를 만들지 않아 역할과 이름이 사라진다
    <View role="radiogroup" aria-label={label} collapsable={false} style={styles.chips}>
      {options.map((option) => (
        <Choice
          key={option.value}
          label={option.label}
          checked={option.value === value}
          onSelect={() => onValueChange(option.value)}
          faceStyle={[styles.chipFace, { backgroundColor: colors["control-bg"] }]}
        />
      ))}
    </View>
  );
}

type ChoiceProps = {
  label: string;
  checked: boolean;
  onSelect: () => void;
  style?: StyleProp<ViewStyle>;
  /** 고르지 않았을 때의 면. */
  faceStyle: StyleProp<ViewStyle>;
};

function Choice({ label, checked, onSelect, style, faceStyle }: ChoiceProps) {
  const colors = useColors();
  return (
    <Pressable
      role="radio"
      aria-checked={checked}
      onPress={checked ? undefined : onSelect}
      hitSlop={touchSlop({ height: sizes["control-h"] })}
      style={style}
    >
      {({ pressed }) => (
        <PressScale
          pressed={pressed}
          style={[styles.face, faceStyle, (checked || pressed) && { backgroundColor: colors[checked ? "ink" : "fill-hover"] }]}
        >
          <Text type="body-compact-strong" color={checked ? "on-ink" : pressed ? "ink" : "ink-2"}>{label}</Text>
        </PressScale>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: "row", borderRadius: radius[12] },
  fill: { alignSelf: "stretch" },
  segment: { flexGrow: 1 },
  evenSegment: { flex: 1 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space[8] },
  face: { alignItems: "center", justifyContent: "center", height: sizes["control-h"], minWidth: sizes["control-h"] },
  segmentFace: { paddingHorizontal: space[16], borderRadius: radius[12] },
  chipFace: { paddingHorizontal: space[12], borderRadius: radius.pill },
});

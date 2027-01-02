import { Pressable, StyleSheet, View } from "react-native";
import { useFontScale } from "./fontScale";
import { Skeleton } from "./Skeleton";
import { Text } from "./Text";
import { sizes, space } from "./tokens";
import { TOUCH_MIN, touchSlop } from "./touch";

const HEIGHT = sizes["control-h"];
/**
 * 헤더 밑에 붙으면 위로 넓힌 것을 헤더가 덮으므로 모자란 높이를 아래에 모두 더한다.
 * 위는 더 넓히지 않는다. 탭이 뒤에 그려져 바로 위의 링크를 덮는다.
 */
const SLOP = { ...touchSlop({ width: HEIGHT, height: HEIGHT }), bottom: TOUCH_MIN - HEIGHT };

type Props<K extends string> = {
  /** 탭 묶음의 이름. 화면에는 쓰지 않고 읽어 준다. */
  label: string;
  /** count 는 이름 아래 작은 줄의 덧붙임이다. null 은 개수를 기다리는 중이고, 빈 글은 모르는 것이라 줄의 자리만 비운다. */
  items: readonly { key: K; label: string; count?: string | null }[];
  current: K;
  onPress: (key: K) => void;
  /** even 줄을 같은 폭으로 나눈다 · start 글자만큼의 폭으로 왼쪽부터 놓는다. */
  layout?: "even" | "start";
};

/** 같은 대상의 다른 보기로 옮기는 탭. 본문 글꼴의 한글은 보통과 굵은 글자의 폭이 같아 지금 탭이 바뀌어도 폭이 그대로다. */
export function Tabs<K extends string>({ label, items, current, onPress, layout = "even" }: Props<K>) {
  // 덧붙임이 있으면 모든 이름을 같은 높이(위쪽)에 둔다
  const counted = items.some(({ count }) => count !== undefined);
  return (
    // 안드로이드는 바탕이 없는 View 를 만들지 않아 역할과 이름이 사라진다
    <View role="tablist" aria-label={label} collapsable={false} style={[styles.tabs, layout === "start" && styles.fromStart]}>
      {items.map(({ key, label: name, count }) => {
        const selected = key === current;
        return (
          <Pressable
            key={key}
            role="tab"
            aria-label={count ? `${name} ${count}` : name}
            aria-selected={selected}
            onPress={() => onPress(key)}
            hitSlop={SLOP}
            style={[styles.tab, layout === "even" ? styles.even : styles.start, counted && styles.counted]}
          >
            {({ pressed }) => (
              <>
                <Text type={selected ? "tab-strong" : "tab"} color={selected || pressed ? "ink" : "ink-3"}>{name}</Text>
                {count === null ? <CountWait /> : null}
                {typeof count === "string" ? <Text type="caption" color="ink-3">{count || " "}</Text> : null}
              </>
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

/** 개수가 올 자리. 위아래 여백까지 더하면 개수 한 줄의 높이다. */
function CountWait() {
  const scale = useFontScale();
  return <View style={{ paddingVertical: space[2] * scale }}><Skeleton width={44} height={12} /></View>;
}

const styles = StyleSheet.create({
  tabs: { flexDirection: "row", gap: space[4] },
  /** 첫 글자를 아래 카드의 왼쪽 선에 맞춘다. */
  fromStart: { marginLeft: -space[8] },
  tab: { alignItems: "center", justifyContent: "center", minHeight: HEIGHT },
  // 여백을 두면 폭 360 에서 글자를 키웠을 때 목차의 '이기는 법' 이 두 줄로 꺾인다
  even: { flex: 1 },
  start: { minWidth: HEIGHT, paddingHorizontal: space[8] },
  // 글자를 키우면 두 줄이 44 를 넘으므로 아래에도 여백을 두고 따라 높아진다
  counted: { justifyContent: "flex-start", paddingVertical: 3 },
});

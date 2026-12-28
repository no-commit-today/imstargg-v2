import { useRef, useState } from "react";
import { Pressable, StyleSheet, type HostInstance } from "react-native";
import { Icon } from "./Icon";
import { AnchoredOverlay } from "./overlay/AnchoredOverlay";
import { useOverlayRoot } from "./overlay/OverlayRoot";
import type { Anchor } from "./overlay/place";
import { useColors } from "./Surface";
import { Text } from "./Text";
import { sizes, space } from "./tokens";
import { headSlop, TOUCH_MIN, touchSlop } from "./touch";

const SIZE = sizes["control-h"];
const ICON = 14;
/** 그림 밖의 누르는 자리. */
const PAD = (SIZE - ICON) / 2;
/** 이름과 그림 사이의 틈. */
const GAP = space[2];
const MAX_WIDTH = 240;
/** 글자를 1.3배로 키운 다섯 줄의 높이. 아래에 이만큼 없으면 위로 뜬다. */
const TALLEST = 135;

type Props = {
  /** 지표의 이름. 물음표가 '픽률 설명' 으로 읽힌다. */
  metric: string;
  text: string;
  /** inline 글자 줄 · head 표의 머리칸 · head-sort 머리칸의 정렬 단추 바로 뒤. 그림의 자리는 같고 닿는 자리만 다르다. */
  place?: keyof typeof SLOPS;
};

const SLOPS = {
  inline: touchSlop({ width: SIZE, height: SIZE }),
  head: headSlop({ width: SIZE, height: SIZE }),
  "head-sort": { ...headSlop({ height: SIZE }), right: TOUCH_MIN - SIZE },
};

/** 지표 이름 바로 뒤의 물음표. 누르면 뜻이 뜬다. */
export function MetricDescription({ metric, text, place = "inline" }: Props) {
  const { measure } = useOverlayRoot();
  const colors = useColors();
  const mark = useRef<HostInstance>(null);
  const description = useRef<HostInstance>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  return (
    <>
      <Pressable
        ref={mark}
        role="button"
        aria-label={`${metric} 설명`}
        aria-expanded={anchor !== null}
        onPress={() => setAnchor(measure(mark.current!))}
        hitSlop={SLOPS[place]}
        style={[styles.mark, place === "head-sort" && styles.afterSort]}
      >
        <Icon name="circle-question-mark" size={ICON} color={colors[anchor ? "ink" : "ink-3"]} />
      </Pressable>
      {anchor ? (
        <AnchoredOverlay anchor={anchor} width={MAX_WIDTH} height={TALLEST} onClose={() => setAnchor(null)} opener={mark} start={description}>
          {() => <Text ref={description} type="data" style={styles.text}>{text}</Text>}
        </AnchoredOverlay>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  mark: {
    alignItems: "center",
    justifyContent: "center",
    width: SIZE,
    height: SIZE,
    // 누르는 자리만큼 당겨 이름의 줄에서는 그림과 틈 2 만 차지한다. 이름과 가운데를 맞춘 줄에서 그림은 1 위에 선다
    marginTop: -PAD - 1,
    marginRight: -PAD,
    marginBottom: 1 - PAD,
    marginLeft: GAP - PAD,
  },
  // 정렬 단추를 덮지 않게 왼쪽은 틈까지만 닿고 나머지를 오른쪽으로 보낸다
  afterSort: { alignItems: "flex-start", paddingLeft: GAP, marginLeft: 0, marginRight: GAP + ICON - SIZE },
  // 2 는 창의 테두리다
  text: { maxWidth: MAX_WIDTH - 2, paddingVertical: space[8], paddingHorizontal: space[12] },
});

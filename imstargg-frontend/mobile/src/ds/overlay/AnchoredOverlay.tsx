import { useEffect, useState, type ReactNode } from "react";
import { StyleSheet, useWindowDimensions, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { radius } from "~/ds/tokens";
import { FLOAT, Overlay, type OverlayProps } from "./Overlay";
import { EDGE, placeHorizontally, placeVertically, type Anchor } from "./place";

type Props = Omit<OverlayProps, "scrim" | "children"> & {
  anchor: Anchor;
  /** 어느 쪽에 맞출지 정하는 폭. 내용이 이보다 넓어지면 화면 안으로 밀려 들어온다. */
  width: number;
  /** 다 보일 때의 높이. 아래에 들지 않으면 위로 뜬다. */
  height: number;
  /** `room` 은 창이 쓸 수 있는 높이다. 넘지 않게 줄이는 것은 내용의 몫이다. */
  children: (room: number) => ReactNode;
};

/** 누른 자리 바로 아래(모자라면 위)에 뜨는 창. */
export function AnchoredOverlay({ anchor, width, height, onClose, opener, start, children }: Props) {
  const insets = useSafeAreaInsets();
  const screen = useWindowDimensions();
  const size = `${screen.width}x${screen.height}`;
  const [openedSize] = useState(size);
  // 화면을 돌리거나 펴면 잰 자리가 맞지 않는다
  const moved = size !== openedSize;
  useEffect(() => {
    if (moved) onClose();
  }, [moved, onClose]);

  const { style, room } = placeVertically(anchor, insets, height);
  const { atEnd, offset } = placeHorizontally(anchor, width);
  return (
    <Overlay onClose={onClose} opener={opener} start={start}>
      <View style={[styles.row, atEnd && styles.atEnd, style]}>
        {/* 창이 넓어지면 이 빈칸이 줄어 창이 화면 안에 남는다 */}
        <View style={[styles.gap, { flexBasis: offset }]} />
        <View testID="float" style={styles.float}>{children(room)}</View>
      </View>
    </Overlay>
  );
}

const styles = StyleSheet.create({
  row: { position: "absolute", left: EDGE, right: EDGE, flexDirection: "row", pointerEvents: "box-none" },
  atEnd: { flexDirection: "row-reverse" },
  // 이 자리를 눌러도 창 밖을 누른 것이다
  gap: { flexShrink: 1, pointerEvents: "none" },
  float: { ...FLOAT, maxWidth: "100%", borderRadius: radius[12] },
});

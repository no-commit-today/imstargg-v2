import { useRef, useState, type ReactNode, type Ref, type RefObject } from "react";
import { ScrollView, StyleSheet, View, type HostInstance, type ScrollViewInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IconButton } from "./Button";
import { FLOAT, Overlay } from "./overlay/Overlay";
import { EDGE } from "./overlay/place";
import { Text } from "./Text";
import { radius, space } from "./tokens";
import { useKeyboardHeight } from "./useKeyboardHeight";

type Props = {
  title: string;
  /** 제목 앞의 얼굴. 제목이 옆에 있으므로 읽지 않는 것을 준다. */
  leading?: ReactNode;
  /** 제목 아래의 작은 줄. null 은 기다리는 중이라 자리만 비운다. */
  caption?: string | null;
  onClose: () => void;
  /** 연 버튼. 닫히면 읽기 초점이 돌아간다. */
  opener: RefObject<HostInstance | null>;
  /** 표를 담는 넓은 창. 내용이 창의 좌우 끝까지 닿고 스스로 민다. */
  table?: boolean;
  /** 내용이 오기 전부터 쓸 수 있는 높이를 다 쓴다. */
  tall?: boolean;
  /** 본문을 미는 것. */
  scroller?: Ref<ScrollViewInstance>;
  children: ReactNode;
};

/** 빈 글은 줄의 높이를 갖지 않는다. */
const NO_BREAK_SPACE = "\u00a0";

/** 화면 가운데 뜨는 창. 그리는 동안 열려 있다. */
export function Dialog({ title, leading, caption, onClose, opener, table = false, tall = false, scroller, children }: Props) {
  const heading = useRef<HostInstance>(null);
  const insets = useSafeAreaInsets();
  // 위아래를 큰 쪽으로 같게 띄워야 화면 한가운데에 선다
  const paddingVertical = Math.max(insets.top, insets.bottom) + EDGE;
  // 안드로이드의 창은 자판이 떠도 줄지 않는다. 자판이 있는 동안은 그 위의 자리만 쓴다
  const keyboard = useKeyboardHeight();
  // 열 때 떠 있던 자판은 곧 내려간다. 그 위로 줄였다가 되돌리면 창이 움직인다
  const [avoids, setAvoids] = useState(keyboard === 0);
  if (!avoids && keyboard === 0) setAvoids(true);
  return (
    <Overlay onClose={onClose} opener={opener} start={heading} scrim>
      <View style={[styles.area, { paddingVertical }, avoids && keyboard > 0 && { paddingBottom: keyboard + insets.bottom + EDGE }]}>
        <View testID="dialog" style={[styles.dialog, table && styles.wide, tall && styles.tall]}>
          <View testID="dialog-head" style={[styles.head, !!leading && styles.withFace]}>
            {leading}
            <View style={[styles.title, !leading && styles.alone]}>
              <Text ref={heading} type={leading ? "title-4" : "title-section"} role="heading" lines={leading ? 1 : 2}>{title}</Text>
              {caption === undefined ? null : <Text type="caption" color="ink-3" aria-hidden={caption === null}>{caption ?? NO_BREAK_SPACE}</Text>}
            </View>
            <IconButton icon="x" label="닫기" onPress={onClose} />
          </View>
          {table ? (
            <View style={styles.table}>{children}</View>
          ) : (
            <ScrollView ref={scroller} style={styles.body} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              {children}
            </ScrollView>
          )}
        </View>
      </View>
    </Overlay>
  );
}

const styles = StyleSheet.create({
  area: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: EDGE, pointerEvents: "box-none" },
  dialog: { ...FLOAT, width: "100%", maxWidth: 448, maxHeight: "100%", borderRadius: radius[16] },
  wide: { maxWidth: 640 },
  tall: { height: "100%" },
  head: { flexDirection: "row", alignItems: "center", gap: space[8], minHeight: 56, paddingLeft: space[16], paddingRight: space[4] },
  withFace: { gap: space[12] },
  title: { flex: 1 },
  // 두 줄이 되어도 머리의 위아래에 붙지 않는다
  alone: { paddingVertical: space[8] },
  // 내용이 짧으면 창도 줄고, 길면 창이 화면 안에서 멈추고 본문이 줄어든다
  body: { flexGrow: 0 },
  content: { paddingTop: space[4], paddingHorizontal: space[16], paddingBottom: space[16] },
  table: { flexShrink: 1, paddingBottom: space[8] },
});

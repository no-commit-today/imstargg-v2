import { useRef, type ReactNode, type RefObject } from "react";
import { ScrollView, StyleSheet, View, type HostInstance } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { IconButton } from "./Button";
import { FLOAT, Overlay } from "./overlay/Overlay";
import { EDGE } from "./overlay/place";
import { Text } from "./Text";
import { radius, space } from "./tokens";

type Props = {
  title: string;
  onClose: () => void;
  /** 연 버튼. 닫히면 읽기 초점이 돌아간다. */
  opener: RefObject<HostInstance | null>;
  /** 표를 담는 넓은 창. 내용이 창의 좌우 끝까지 닿고 스스로 민다. */
  table?: boolean;
  children: ReactNode;
};

/** 화면 가운데 뜨는 창. 그리는 동안 열려 있다. */
export function Dialog({ title, onClose, opener, table = false, children }: Props) {
  const heading = useRef<HostInstance>(null);
  const insets = useSafeAreaInsets();
  // 위아래를 큰 쪽으로 같게 띄워야 화면 한가운데에 선다
  const paddingVertical = Math.max(insets.top, insets.bottom) + EDGE;
  return (
    <Overlay onClose={onClose} opener={opener} start={heading} scrim>
      <View style={[styles.area, { paddingVertical }]}>
        <View testID="dialog" style={[styles.dialog, table && styles.wide]}>
          <View testID="dialog-head" style={styles.head}>
            <Text ref={heading} type="title-section" role="heading" lines={1} style={styles.title}>{title}</Text>
            <IconButton icon="x" label="닫기" onPress={onClose} />
          </View>
          {table ? (
            <View style={styles.table}>{children}</View>
          ) : (
            <ScrollView style={styles.body} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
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
  head: { flexDirection: "row", alignItems: "center", gap: space[8], minHeight: 56, paddingLeft: space[16], paddingRight: space[4] },
  title: { flex: 1 },
  // 내용이 짧으면 창도 줄고, 길면 창이 화면 안에서 멈추고 본문이 줄어든다
  body: { flexGrow: 0 },
  content: { paddingTop: space[4], paddingHorizontal: space[16], paddingBottom: space[16] },
  table: { flexShrink: 1, paddingBottom: space[8] },
});

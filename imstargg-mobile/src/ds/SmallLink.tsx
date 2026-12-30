import type { Ref } from "react";
import { Pressable, StyleSheet, type HostInstance } from "react-native";
import { Text } from "./Text";
import { space } from "./tokens";
import { TOUCH_MIN, touchSlop } from "./touch";

/** 보이지 않는 칸의 높이. */
export const SMALL_LINK_HEIGHT = 44;
const SLOP = touchSlop({ height: SMALL_LINK_HEIGHT });
/** 두 글자 이름도 여백까지 44 는 되어 이만큼이면 넉넉하다. */
const FIRST_SLOP = { ...SLOP, left: TOUCH_MIN - 44 };

type Props = {
  children: string;
  onPress: () => void;
  /** 창을 열면 button 이다. */
  role?: "link" | "button";
  /** 옆 링크와의 사이를 누르는 자리로 채운다. */
  spaced?: boolean;
  /** 줄의 첫 링크. 왼쪽의 빈 여백까지 눌린다. 오른쪽으로 넓히면 다음 링크가 덮는다. */
  first?: boolean;
  /** 창을 연 것이면 닫힌 뒤 읽기 초점이 돌아올 자리. */
  ref?: Ref<HostInstance>;
};

/** 밑줄을 그은 작은 글. */
export function SmallLink({ children, onPress, role = "link", spaced = false, first = false, ref }: Props) {
  return (
    <Pressable ref={ref} role={role} onPress={onPress} hitSlop={first ? FIRST_SLOP : SLOP} style={[styles.link, spaced && styles.spaced]}>
      {({ pressed }) => <Text type="caption" color={pressed ? "ink" : "ink-2"} underline>{children}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  link: { alignSelf: "flex-start", justifyContent: "center", minHeight: SMALL_LINK_HEIGHT },
  spaced: { paddingHorizontal: space[12] },
});

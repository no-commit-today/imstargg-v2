import { createContext, use, useEffect, useId, useLayoutEffect, useState, type ReactNode, type RefObject } from "react";
import { Pressable, StyleSheet, type HostInstance, type ViewStyle } from "react-native";
import { Surface } from "~/ds/Surface";
import { colors, shadows } from "~/ds/tokens";
import { useOverlayRoot } from "./OverlayRoot";

/** 창을 여는 화면이 지금 맨 위에 보이는가. 화면마다 알려 준다. */
export const ScreenShownContext = createContext(true);

/** 떠 있는 면. 모서리와 자리는 창마다 다르다. */
export const FLOAT: ViewStyle = {
  overflow: "hidden",
  borderWidth: 1,
  borderColor: colors.line,
  backgroundColor: colors["surface-float"],
  boxShadow: shadows.float,
};

export type OverlayProps = {
  /** 밖을 누르거나 뒤로 가거나 다른 화면으로 가면 부른다. */
  onClose: () => void;
  /** 연 버튼. 닫히면 읽기 초점이 돌아간다. */
  opener: RefObject<HostInstance | null>;
  /** 열리면 읽기 초점이 갈 곳. */
  start?: RefObject<HostInstance | null>;
  /** 뒤 화면을 막으로 덮는다. 닫기 버튼이 따로 있는 창에 쓴다. */
  scrim?: boolean;
  children: ReactNode;
};

/**
 * 떠 있는 창 하나. 부르는 자리에는 아무것도 그리지 않고 뿌리의 맨 위에 그린다. 그리는 동안 열려 있다.
 * 적는 값은 창 안의 부품이 가진다. 부른 쪽이 가지면 한 박자 늦게 돌아와 입력 칸이 앞 글자로 되돌아간다.
 */
export function Overlay({ onClose, opener, start, scrim = false, children }: OverlayProps) {
  const id = useId();
  const { put, remove } = useOverlayRoot();
  const shownNow = use(ScreenShownContext);
  // 멈춘 화면은 돌아와서야 닫는 일을 하므로, 열릴 때 가려져 있었는지를 남겨 둔다
  const [openedShown] = useState(shownNow);
  const screenShown = shownNow && openedShown;
  // 이동한 뒤에 앞 화면에서 연 창은 새 화면 위에 올리지 않고 닫는다
  useEffect(() => {
    if (!screenShown) onClose();
  }, [screenShown, onClose]);
  useLayoutEffect(() => {
    if (!screenShown) return;
    put({
      id,
      onClose,
      opener,
      start,
      node: (
        <>
          <Pressable
            style={[StyleSheet.absoluteFill, scrim && styles.scrim]}
            role="button"
            aria-label="닫기"
            aria-hidden={scrim}
            onPress={onClose}
          />
          <Surface name="float">{children}</Surface>
        </>
      ),
    });
  });
  useLayoutEffect(() => () => remove(id), [id, remove]);
  return null;
}

const styles = StyleSheet.create({ scrim: { backgroundColor: colors.scrim } });

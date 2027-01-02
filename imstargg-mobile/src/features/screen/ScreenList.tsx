import { useCallback, useEffect, useRef, type ReactNode } from "react";
import { Keyboard, Platform, RefreshControl, useWindowDimensions, View, type FlatList, type ListRenderItem } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaFrame, useSafeAreaInsets } from "react-native-safe-area-context";
import { Gutter } from "~/ds/Gutter";
import { sizes, space } from "~/ds/tokens";
import { HEADER_HEIGHT } from "./headerState";
import { ScreenShell, type ScreenProps } from "./ScreenShell";
import { useRefresh, useScreenScroll } from "./useScreenScroll";

interface Props<Item> extends ScreenProps {
  data: readonly Item[];
  keyExtractor: (item: Item) => string;
  /** data 와 이 함수가 바뀔 때만 줄을 다시 그린다. */
  renderItem: ListRenderItem<Item>;
  /** 줄 높이가 모두 같은 목록에만 준다. 그리지 않은 줄의 자리도 잡혀 세게 밀어도 중간에 멈추지 않는다. */
  rowHeight?: number;
  /** 줄 뒤에 오는 것(더 보기). 화면 폭을 다 쓴다. */
  foot?: ReactNode;
  /**
   * 적는 칸처럼 화면의 위쪽에 붙잡아 둘 자리. head 의 맨 위에서 잰다.
   * 값이 오면 상태 줄 띠 아래로 밀고, 값이 있는 동안에는 줄이 줄어도 그 자리에 머문다.
   */
  keepAt?: number | null;
  /** 내용이 짧아도 상태 줄 띠까지 밀 수 있는 자리. head 의 맨 위에서 잰다. 줄이 줄어도 그 위로 내려 둔 자리가 그대로다. */
  reachable?: number;
}

/** 붙잡은 자리와 상태 줄 띠 사이. */
const KEPT_GAP = space[12];

/** 보이는 줄만 그리는 목록의 화면. 줄과 붙는 머리줄은 여백 안에 선다. */
export function ScreenList<Item>({ head, renderSticky, onRefresh, data, keyExtractor, renderItem, rowHeight, foot, keepAt = null, reachable, ...header }: Props<Item>): ReactNode {
  const list = useRef<FlatList>(null);
  const { top, bottom } = useSafeAreaInsets();
  const { height } = useSafeAreaFrame();
  // 화면보다 적게 그리면 덩어리로 찬 화면이 값이 온 순간 잠깐 줄어든다. 줄 높이를 모르면 가장 낮은 줄로 센다
  const filled = Math.ceil(useWindowDimensions().height / (rowHeight ?? sizes["row-h-mobile"]));
  const { onScroll, onHeadLayout, hideHeader, headerStyle, stickyStyle } = useScreenScroll();
  const refresh = useRefresh(onRefresh);
  const renderRow = useCallback<ListRenderItem<Item>>((info) => <Gutter>{renderItem(info)}</Gutter>, [renderItem]);
  /** 붙잡은 자리가 내용 안에서 놓인 곳. */
  const kept = keepAt === null ? null : HEADER_HEIGHT + keepAt;
  const pushed = useRef(false);
  useEffect(() => {
    if (kept === null) {
      pushed.current = false;
      return;
    }
    const push = () => {
      pushed.current = true;
      // 소수로 밀면 바로 윗줄의 끝이 띠 아래에 비친다
      const offset = Math.ceil(kept - KEPT_GAP);
      hideHeader(offset);
      // 천천히 밀면 그사이 키보드가 틀을 줄여, 안드로이드가 초점이 있는 칸을 스스로 미는 것과 겹친다
      list.current?.scrollToOffset({ offset, animated: false });
    };
    // 안드로이드는 미는 명령을 바뀐 화면보다 먼저 듣는다. 최소 높이가 선 다음 그림에서 민다.
    // 효과는 화면으로 돌아올 때 다시 돈다. 이미 밀었으면 그사이 옮긴 자리를 빼앗지 않는다
    const frame = pushed.current ? null : requestAnimationFrame(push);
    // 놓지 않은 채 다른 줄을 보다가 다시 적는다
    const shown = Keyboard.addListener("keyboardDidShow", push);
    return () => {
      if (frame !== null) cancelAnimationFrame(frame);
      shown.remove();
    };
  }, [kept, hideHeader]);
  const lowest = keepAt ?? reachable;
  const sticky = (stuck: boolean) => (renderSticky ? <Gutter>{renderSticky(stuck)}</Gutter> : null);
  return (
    <ScreenShell {...header} headerStyle={headerStyle} stickyStyle={stickyStyle} sticky={sticky(true)} onPressCurrent={() => list.current?.scrollToOffset({ offset: 0, animated: true })}>
      <Animated.FlatList
        ref={list}
        testID="scroll"
        data={data}
        keyExtractor={keyExtractor}
        renderItem={renderRow}
        strictMode
        initialNumToRender={filled}
        getItemLayout={rowHeight ? (_, index) => ({ index, length: rowHeight, offset: rowHeight * index }) : undefined}
        ListHeaderComponent={
          <>
            <View testID="screen-head" collapsable={false} onLayout={onHeadLayout}>{head}</View>
            {sticky(false)}
          </>
        }
        ListFooterComponent={foot ? <>{foot}</> : undefined}
        onScroll={onScroll}
        keyboardShouldPersistTaps="handled"
        // 미리보기는 코드로 민 것에도 키보드를 내리며 적는 칸의 초점을 뺏는다
        keyboardDismissMode={Platform.OS === "web" ? "none" : "on-drag"}
        refreshControl={onRefresh ? <RefreshControl {...refresh} progressViewOffset={HEADER_HEIGHT} /> : undefined}
        contentContainerStyle={{
          paddingTop: HEADER_HEIGHT,
          paddingBottom: space[32] + bottom,
          // 키보드의 높이는 넣지 않는다. 키보드가 내려가 틀이 다시 커져도 그 자리에 머문다
          minHeight: lowest === undefined ? undefined : HEADER_HEIGHT + lowest + height - top,
        }}
      />
    </ScreenShell>
  );
}

import { useCallback, useRef, type ReactNode } from "react";
import { RefreshControl, View, type FlatList, type ListRenderItem } from "react-native";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Gutter } from "~/ds/Gutter";
import { space } from "~/ds/tokens";
import { useKeyboardHeight } from "~/platform/useKeyboardHeight";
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
}

/** 보이는 줄만 그리는 목록의 화면. 줄과 붙는 머리줄은 여백 안에 선다. */
export function ScreenList<Item>({ head, renderSticky, onRefresh, data, keyExtractor, renderItem, rowHeight, foot, ...header }: Props<Item>): ReactNode {
  const list = useRef<FlatList>(null);
  const { bottom } = useSafeAreaInsets();
  // 키보드가 떠도 창은 줄지 않는다. 내용이 화면에 다 들어가면 밀리지 않아 가린 줄을 볼 길이 없다
  const keyboard = useKeyboardHeight();
  const { onScroll, onHeadLayout, ...moved } = useScreenScroll();
  const refresh = useRefresh(onRefresh);
  const renderRow = useCallback<ListRenderItem<Item>>((info) => <Gutter>{renderItem(info)}</Gutter>, [renderItem]);
  const sticky = (stuck: boolean) => (renderSticky ? <Gutter>{renderSticky(stuck)}</Gutter> : null);
  return (
    <ScreenShell {...header} {...moved} sticky={sticky(true)} onPressCurrent={() => list.current?.scrollToOffset({ offset: 0, animated: true })}>
      <Animated.FlatList
        ref={list}
        testID="scroll"
        data={data}
        keyExtractor={keyExtractor}
        renderItem={renderRow}
        strictMode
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
        keyboardDismissMode="on-drag"
        refreshControl={onRefresh ? <RefreshControl {...refresh} progressViewOffset={HEADER_HEIGHT} /> : undefined}
        contentContainerStyle={{ paddingTop: HEADER_HEIGHT, paddingBottom: space[32] + bottom + keyboard }}
      />
    </ScreenShell>
  );
}

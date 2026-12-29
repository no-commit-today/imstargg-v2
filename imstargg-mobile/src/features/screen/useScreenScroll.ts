import { useCallback, useLayoutEffect, useState } from "react";
import type { LayoutChangeEvent } from "react-native";
import { Easing, ReduceMotion, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withTiming } from "react-native-reanimated";
import { useStill } from "~/ds/motion";
import { motion } from "~/ds/tokens";
import { useIsOnline } from "~/platform/useIsOnline";
import { HEADER_HEIGHT, INITIAL_HEADER, nextHeaderState } from "./headerState";

const MOVE = { duration: motion.bar, easing: Easing.bezier(...motion.ease), reduceMotion: ReduceMotion.Never };
/** 붙지 않은 사본을 치워 두는 자리. 투명하게만 하면 그 자리의 누름을 가로챈다. */
const AWAY = -10000;

/** 스크롤에 따라 헤더를 숨기고 머리줄의 사본을 보인다. 화면을 다시 그리지 않고 UI 스레드에서 자리만 바꾼다. */
export function useScreenScroll() {
  const still = useStill();
  const header = useSharedValue(INITIAL_HEADER);
  const headerY = useSharedValue(0);
  const scrollY = useSharedValue(0);
  /** 더 내릴 수 없는 자리. 밀리지 않는 화면은 0 이하다. */
  const endY = useSharedValue(0);
  /** 머리줄이 내용 안에서 놓인 자리. */
  const stickyY = useSharedValue(Number.MAX_SAFE_INTEGER);

  const onScroll = useAnimatedScrollHandler((event) => {
    const before = header.get();
    const next = nextHeaderState(before, event);
    header.set(next);
    endY.set(event.contentSize.height - event.layoutMeasurement.height);
    scrollY.set(event.contentOffset.y);
    if (next.hidden === before.hidden) return;
    const to = next.hidden ? -HEADER_HEIGHT : 0;
    headerY.set(still ? to : withTiming(to, MOVE));
  });
  // 화면이 가려지면 Reanimated 가 움직임을 그 자리에서 그친다. 다시 보일 때 끝 자리에 놓는다
  useLayoutEffect(() => headerY.set(header.get().hidden ? -HEADER_HEIGHT : 0), [header, headerY]);
  const headerStyle = useAnimatedStyle(() => ({ transform: [{ translateY: headerY.get() }] }));
  const stickyStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scrollY.get() + HEADER_HEIGHT + headerY.get() > stickyY.get() ? 0 : AWAY }],
  }));
  const onHeadLayout = useCallback(({ nativeEvent }: LayoutChangeEvent) => stickyY.set(HEADER_HEIGHT + nativeEvent.layout.height), [stickyY]);
  /** 코드로 y 까지 밀 때 헤더를 숨긴다. 조금 내리거나 올린 것으로 읽히면 헤더가 나와 밀어 둔 자리를 덮는다. */
  const hideHeader = useCallback(
    (y: number) => {
      header.set({ hidden: true, goingDown: true, y, turn: y });
      headerY.set(still ? -HEADER_HEIGHT : withTiming(-HEADER_HEIGHT, MOVE));
    },
    [header, headerY, still],
  );
  return { onScroll, onHeadLayout, hideHeader, scrollY, endY, headerStyle, stickyStyle };
}

/**
 * 당겨서 다시 받기. 받는 일이 끝날 때까지 돈다.
 * 연결이 없으면 조회가 멈춘 채 끝나지 않으므로 돌지 않고, 연결이 돌아와 이어서 받는 동안 다시 돈다.
 */
export function useRefresh(refresh: (() => Promise<unknown>) | undefined) {
  const [refreshing, setRefreshing] = useState(false);
  const isOnline = useIsOnline();
  const onRefresh = useCallback(() => {
    if (!refresh) return;
    const stop = () => setRefreshing(false);
    setRefreshing(true);
    refresh().then(stop, stop);
  }, [refresh]);
  return { refreshing: refreshing && isOnline, onRefresh };
}

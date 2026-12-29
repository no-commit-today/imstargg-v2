import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import type { HostInstance, LayoutChangeEvent } from "react-native";
import { GestureStateManager, usePanGesture, type PanGestureConfig } from "react-native-gesture-handler";
import { useAnimatedStyle, useFrameCallback, useSharedValue } from "react-native-reanimated";
import { axisOf, flow, isGliding, place, release, wrap, type Lap, type Rail } from "./railMotion";

/** 화면을 열고 이만큼 뒤에 흐르기 시작한다. */
const REST_MS = 2000;
/** 놓기 전에 이만큼 멈춰 있었으면 밀던 빠르기를 버린다. */
const STOPPED_MS = 100;

/** 저절로 왼쪽으로 흐르고 손으로도 밀리는 줄. 자리는 값 하나에만 두고 UI 스레드에서 옮긴다. */
export function useFlow({ count, start }: { count: number; start: number }) {
  const rail = useSharedValue<Rail>({ x: 0, extra: 0, decay: 1 });
  const lap = useSharedValue<Lap>({ width: 0, count, start });
  /** 보이는 폭. */
  const room = useSharedValue(0);
  /** 흐르기까지 남은 시간. */
  const rest = useSharedValue(REST_MS);
  /** 손을 댄 자리. 민 쪽은 한 번만 정한다. */
  const from = useSharedValue({ x: 0, y: 0, decided: false });
  const held = useSharedValue(false);
  /** 미끄러지는 줄을 잡은 손인가. */
  const caught = useSharedValue(false);
  /** 놓은 빠르기. 밀지 않았으면 0 이다. */
  const thrown = useSharedValue(0);
  const movedAt = useSharedValue(0);

  const lapRef = useRef<HostInstance>(null);
  const measureLap = () => {
    // onLayout 이 주는 폭은 미리보기에서 정수라 감을 때 줄이 튄다. 화면이 가려지면 잴 것이 없거나 0 이다
    const width = lapRef.current?.getBoundingClientRect().width ?? 0;
    if (width > 0) lap.set({ width, count, start });
  };
  // onLayout 은 그린 뒤에 온다. 이벤트가 줄어 한 벌이 짧아지면 그동안 줄의 끝이 비므로 그리기 전에도 잰다
  useLayoutEffect(measureLap);

  // 화면이 가려지면 훅이 등록을 풀어 스스로 멈춘다
  useFrameCallback(({ timeSincePreviousFrame }) => {
    if (held.get() || lap.get().width === 0 || timeSincePreviousFrame === null) return;
    if (rest.get() > 0) rest.set(rest.get() - timeSincePreviousFrame);
    else rail.set(flow(rail.get(), timeSincePreviousFrame, lap.get()));
  });

  // 손을 댄 채 화면이 가려지면 떼는 것을 듣지 못해, 돌아와도 줄이 서 있다
  useEffect(() => () => held.set(false), [held]);

  // 다시 그릴 때마다 설정을 기기로 다시 보내지 않게 고정한다
  const config = useMemo<PanGestureConfig>(
    () => ({
      // 정해 둔 경계(activeOffsetX · failOffsetY)는 세로를 먼저 보아 비스듬히 빠르게 민 것을 놓친다
      manualActivation: true,
      maxPointers: 1,
      onTouchesDown: ({ allTouches }) => {
        "worklet";
        const touch = allTouches[0];
        if (touch) from.set({ x: touch.absoluteX, y: touch.absoluteY, decided: false });
      },
      onTouchesMove: ({ handlerTag, allTouches }) => {
        "worklet";
        const { x, y, decided } = from.get();
        const touch = allTouches[0];
        if (decided || !touch) return;
        const axis = axisOf(Math.abs(touch.absoluteX - x), Math.abs(touch.absoluteY - y));
        if (axis === null) return;
        from.set({ x, y, decided: true });
        if (axis === "x") GestureStateManager.activate(handlerTag);
        else GestureStateManager.fail(handlerTag);
      },
      onBegin: () => {
        "worklet";
        held.set(true);
        rest.set(0);
        thrown.set(0);
        caught.set(isGliding(rail.get()));
      },
      onUpdate: ({ changeX }) => {
        "worklet";
        movedAt.set(performance.now());
        rail.set({ ...rail.get(), x: wrap(rail.get().x - changeX, lap.get()) });
      },
      onDeactivate: ({ velocityX, canceled }) => {
        "worklet";
        const stopped = canceled || performance.now() - movedAt.get() > STOPPED_MS;
        thrown.set(stopped ? 0 : -velocityX / 1000);
      },
      onFinalize: () => {
        "worklet";
        rail.set(release(rail.get(), thrown.get(), lap.get(), room.get()));
        held.set(false);
      },
    }),
    [rail, lap, room, rest, from, held, caught, thrown, movedAt],
  );
  const pan = usePanGesture(config);
  // 한 벌의 폭이 바뀌면 손을 대고 있어도 새 폭으로 감는다
  const moved = useAnimatedStyle(() => ({ transform: [{ translateX: start - place(rail.get().x, lap.get()) }] }));

  return {
    pan,
    moved,
    isCaught: () => caught.get(),
    onRailLayout: ({ nativeEvent }: LayoutChangeEvent) => room.set(nativeEvent.layout.width),
    lapRef,
    onLapLayout: measureLap,
  };
}

import { useEffect, useState, useSyncExternalStore, type ReactNode } from "react";
import { AccessibilityInfo, type StyleProp, type ViewStyle } from "react-native";
import Animated, { cancelAnimation, Easing, ReduceMotion, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated";
import { motion } from "./tokens";

// Reanimated 는 '움직임 줄이기' 를 앱을 켤 때 한 번만 읽는다. 켜 둔 채 바꿔도 따르게 여기서 듣고 Reanimated 의 판단은 끈다
let reduced = false;
const subscribers = new Set<() => void>();
const setReduced = (on: boolean) => {
  reduced = on;
  subscribers.forEach((notify) => notify());
};
AccessibilityInfo.isReduceMotionEnabled().then(setReduced, () => undefined);
AccessibilityInfo.addEventListener("reduceMotionChanged", setReduced);

const subscribe = (notify: () => void) => {
  subscribers.add(notify);
  return () => void subscribers.delete(notify);
};
/** 기기의 '움직임 줄이기' 가 켜져 있는가. */
export const useStill = () => useSyncExternalStore(subscribe, () => reduced);

const timing = (duration: number) => ({ duration, reduceMotion: ReduceMotion.Never });
const PRESS = timing(motion.press);
const TURN = timing(motion.state);
/** 진행 아이콘은 1초에 한 바퀴를 고르게 돈다. */
const SPIN = { ...timing(1000), easing: Easing.linear };
const REVEAL = { ...timing(motion.reveal), easing: Easing.bezier(...motion.ease) };
/** 펼친 내용이 내려오는 거리. */
const REVEAL_DROP = 4;

type PressScaleProps = { pressed: boolean; style?: StyleProp<ViewStyle>; children: ReactNode };

/** 채운 컨트롤의 보이는 면. 누르는 동안 살짝 줄어든다. 닿는 범위는 줄지 않게 Pressable 안에 둔다. */
export function PressScale({ pressed, style, children }: PressScaleProps) {
  const still = useStill();
  const scale = pressed && !still ? motion["press-scale"] : 1;
  const scaled = useAnimatedStyle(() => ({ transform: [{ scale: withTiming(scale, PRESS) }] }));
  return <Animated.View style={[style, scaled]}>{children}</Animated.View>;
}

/** 꺾쇠. 열리면 반 바퀴 돈다. */
export function Turn({ on, children }: { on: boolean; children: ReactNode }) {
  const still = useStill();
  const angle = on ? "180deg" : "0deg";
  const turned = useAnimatedStyle(() => ({ transform: [{ rotate: still ? angle : withTiming(angle, TURN) }] }));
  return <Animated.View style={turned}>{children}</Animated.View>;
}

/** 기다리는 동안 도는 아이콘. */
export function Spin({ children }: { children: ReactNode }) {
  const still = useStill();
  const angle = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    angle.set(withRepeat(withTiming(360, SPIN), -1, false, undefined, ReduceMotion.Never));
    return () => {
      cancelAnimation(angle);
      angle.set(0);
    };
  }, [still, angle]);
  const spun = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.get()}deg` }] }));
  return <Animated.View style={spun}>{children}</Animated.View>;
}

/** 펼친 내용. 위에서 내려오며 나타나고, 닫힐 때는 바로 사라진다. */
export function Reveal({ children }: { children: ReactNode }) {
  const still = useStill();
  const progress = useSharedValue(still ? 1 : 0);
  useEffect(() => progress.set(still ? 1 : withTiming(1, REVEAL)), [still, progress]);
  const revealed = useAnimatedStyle(() => ({ opacity: progress.get(), transform: [{ translateY: REVEAL_DROP * (progress.get() - 1) }] }));
  return <Animated.View style={revealed}>{children}</Animated.View>;
}

/** 기다림이 이만큼 이어져야 참이다. 그 안에 끝나는 일에는 대기 표시가 보이지 않고, 끝나면 바로 거짓이다. */
export function useDelayed(on: boolean, ms: number): boolean {
  const [passed, setPassed] = useState(false);
  useEffect(() => {
    if (!on) return;
    const timer = setTimeout(() => setPassed(true), ms);
    return () => {
      clearTimeout(timer);
      setPassed(false);
    };
  }, [on, ms]);
  return on && passed;
}

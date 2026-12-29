import type { Ref } from "react";
import { Pressable, StyleSheet, type HostInstance } from "react-native";
import { Icon, type IconName } from "./Icon";
import { PressScale, Spin, useDelayed } from "./motion";
import { useColors } from "./Surface";
import { Text } from "./Text";
import { motion, radius, sizes, space } from "./tokens";
import { touchSlop } from "./touch";

const SIZE = sizes["control-h"];

const LOOKS = {
  primary: { bg: "ink", ink: "on-ink", pressedBg: "ink-2", pressedInk: "on-ink" },
  secondary: { bg: "control-bg", ink: "ink", pressedBg: "fill-hover", pressedInk: "ink" },
  text: { bg: null, ink: "ink-2", pressedBg: "surface-hover", pressedInk: "ink" },
} as const;
const DISABLED = { bg: "surface-hover", ink: "ink-3" } as const;

type ButtonProps = {
  variant: keyof typeof LOOKS;
  /** 동사 하나. */
  children: string;
  /** 읽을 이름. 보이는 글자보다 자세히 읽을 때만 준다. */
  label?: string;
  onPress: () => void;
  icon?: IconName;
  /** 진행 중. 채움은 그대로 두고 아이콘만 돌고 누름을 받지 않는다. */
  busy?: boolean;
  disabled?: boolean;
  /** 다른 화면으로 이동하면 link. */
  role?: "button" | "link";
  /** 창을 여는 버튼이면 그 창의 opener 로 넘긴다. */
  ref?: Ref<HostInstance>;
};

/** 할 일을 거는 버튼. */
export function Button({ variant, children, label, onPress, icon, busy = false, disabled = false, role = "button", ref }: ButtonProps) {
  const colors = useColors();
  // 아이콘이 없던 버튼은 진행 아이콘이 생기며 넓어지므로 금방 끝나는 일에는 넣지 않는다
  const waiting = useDelayed(busy && !icon, motion["delay-busy"]);
  const shownIcon = icon ?? (waiting ? "loader-circle" : null);
  const look = LOOKS[variant];
  return (
    <Pressable
      ref={ref}
      role={role}
      // 안드로이드는 진행 중이면 안의 글자를 읽지 않는다
      aria-label={label ?? children}
      aria-busy={busy}
      disabled={disabled || busy}
      onPress={onPress}
      hitSlop={touchSlop({ height: SIZE })}
    >
      {({ pressed }) => {
        const { bg, ink } = disabled ? DISABLED : pressed ? { bg: look.pressedBg, ink: look.pressedInk } : look;
        const drawnIcon = shownIcon ? <Icon name={shownIcon} color={colors[ink]} /> : null;
        return (
          <PressScale pressed={pressed} style={[styles.button, variant === "text" && styles.text, bg && { backgroundColor: colors[bg] }]}>
            {busy && drawnIcon ? <Spin>{drawnIcon}</Spin> : drawnIcon}
            <Text type="body-compact-strong" color={ink}>{children}</Text>
          </PressScale>
        );
      }}
    </Pressable>
  );
}

type IconButtonProps = {
  icon: IconName;
  /** 읽을 이름. */
  label: string;
  onPress: () => void;
  iconSize?: 16 | 20;
  color?: "ink" | "ink-2" | "down";
  /** 누른 상태의 버튼처럼 그림을 채운다. */
  filled?: boolean;
  /** 다른 화면으로 이동하면 link. */
  role?: "button" | "link";
  /** 창을 여는 버튼이면 그 창의 opener 로 넘긴다. */
  ref?: Ref<HostInstance>;
};

/** 그림뿐인 버튼. */
export function IconButton({ icon, label, onPress, iconSize = 20, color = LOOKS.text.ink, filled, role = "button", ref }: IconButtonProps) {
  const colors = useColors();
  const { pressedBg, pressedInk } = LOOKS.text;
  return (
    <Pressable ref={ref} role={role} aria-label={label} onPress={onPress} hitSlop={touchSlop({ width: SIZE, height: SIZE })}>
      {({ pressed }) => (
        <PressScale pressed={pressed} style={[styles.icon, pressed && { backgroundColor: colors[pressedBg] }]}>
          <Icon name={icon} size={iconSize} color={colors[pressed ? pressedInk : color]} filled={filled} />
        </PressScale>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space[6],
    height: SIZE,
    minWidth: SIZE,
    // 1 은 시안의 투명한 테두리다
    paddingHorizontal: space[16] + 1,
    borderRadius: radius[12],
  },
  text: { paddingHorizontal: space[12] + 1 },
  icon: { alignItems: "center", justifyContent: "center", width: SIZE, height: SIZE, borderRadius: radius[12] },
});

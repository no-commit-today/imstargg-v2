import { useState, type ReactNode, type Ref } from "react";
import { Pressable, StyleSheet, View, type HostInstance } from "react-native";
import { Icon } from "./Icon";
import { Reveal, Turn } from "./motion";
import { Surface } from "./Surface";
import { Text } from "./Text";
import { colors, radius, sizes, space } from "./tokens";

type CardHeadProps = {
  title: string;
  /** 읽기 초점을 이 카드의 제목으로 옮길 때 쓴다. */
  titleRef?: Ref<HostInstance>;
  /** 제목 바로 뒤의 작은 표시. */
  titleAfter?: ReactNode;
  /** 머리 오른쪽의 버튼이나 셀렉트 하나. */
  action?: ReactNode;
};

/** 카드의 머리. 줄이 목록의 칸이라 `Card` 로 감싸지 못하는 묶음은 이것만 쓰고 바탕과 모서리는 스스로 칠한다. */
export function CardHead({ title, titleRef, titleAfter, action }: CardHeadProps) {
  return (
    <View style={styles.head}>
      <View style={styles.title}>
        <Text ref={titleRef} type="title-section" role="heading">{title}</Text>
        {titleAfter}
      </View>
      {action}
    </View>
  );
}

type CardProps = Partial<CardHeadProps> & {
  /** 표나 목록을 카드 끝까지 붙인다. */
  flush?: boolean;
  children: ReactNode;
};

/** 묶음 하나를 담는 면. 제목이 없으면 머리를 그리지 않는다. */
export function Card({ title, titleRef, titleAfter, action, flush = false, children }: CardProps) {
  return (
    <View style={styles.card}>
      <Surface name="card">
        {title ? <CardHead title={title} titleRef={titleRef} titleAfter={titleAfter} action={action} /> : null}
        {flush ? children : <View style={[styles.body, !title && styles.headless]}>{children}</View>}
      </Surface>
    </View>
  );
}

/** 접어 두고 머리를 눌러 펼치는 카드. */
export function FoldCard({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={styles.card}>
      <Surface name="card">
        <Pressable
          role="button"
          aria-expanded={open}
          onPress={() => setOpen(!open)}
          style={({ pressed }) => [styles.head, styles.foldHead, pressed && styles.pressed]}
        >
          <Text type="title-section" style={styles.foldTitle}>{title}</Text>
          <Turn on={open}>
            <Icon name="chevron-down" color={colors["ink-2"]} />
          </Turn>
        </Pressable>
        {open ? (
          <Reveal>
            <View style={styles.body}>{children}</View>
          </Reveal>
        ) : null}
      </Surface>
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius[16], backgroundColor: colors.surface },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space[8],
    minHeight: sizes["card-head-h"],
    paddingTop: space[8],
    paddingRight: space[8],
    paddingBottom: space[4],
    paddingLeft: space[16],
  },
  title: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", flexShrink: 1, columnGap: space[8], rowGap: space[2] },
  // 꺾쇠를 다른 카드의 머리 버튼에 든 글자만큼 안으로 들인다
  foldHead: { paddingRight: space[8] + space[12], borderRadius: radius[16] },
  foldTitle: { flexShrink: 1 },
  pressed: { backgroundColor: colors["surface-hover"] },
  body: { paddingHorizontal: space[16], paddingBottom: space[16] },
  headless: { paddingTop: space[16] },
});

import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { GameImage, type GameArtPath } from "./GameImage";
import { Icon } from "./Icon";
import { useColors } from "./Surface";
import { Text } from "./Text";
import { radius, space } from "./tokens";

/** 같은 상태에는 늘 같은 핀이다. */
const PINS = {
  error: "/assets/leon_phew_pin.png",
  empty: "/assets/poco_sad_pin.png",
  "no-result": "/assets/shelly_phew_pin.png",
  insufficient: "/assets/8bit_sad_pin.png",
  preparing: "/assets/sandy_pin.png",
  unsupported: "/assets/mortis_facepalm_pin.png",
  offline: "/assets/gus_sad_pin.png",
} satisfies Record<string, GameArtPath>;

const PAGE_PINS = {
  error: "/assets/crow_phew_pin.png",
  offline: "/assets/gus_sad_pin.png",
  update: "/assets/pam_pin.webp",
  "not-found": "/assets/edgar_sad_pin.png",
  "no-record": "/assets/otis_pin.png",
  "load-failed": "/assets/leon_phew_pin.png",
  missing: "/assets/spike_facepalm_pin.png",
} satisfies Record<string, GameArtPath>;

/** 바뀌면 스스로 읽히는 View. Text 는 aria-live 를 받지 않고, 안드로이드는 자리만 잡는 View 를 만들지 않으므로 collapsable 을 끈다. */
const LIVE = { "aria-live": "polite", collapsable: false } as const;

type StateViewProps = {
  type: keyof typeof PINS;
  message: string;
  /** 할 일이 있을 때의 버튼 하나. */
  action?: ReactNode;
};

/** 목록이나 표의 자리를 그대로 차지하고 지금 상태를 알린다. */
export function StateView({ type, message, action }: StateViewProps) {
  return (
    <View style={styles.inline}>
      <GameImage src={PINS[type]} style={styles.pin} />
      <View {...LIVE} style={styles.message}>
        <Text type="body-compact" color="ink-2" align="center">{message}</Text>
      </View>
      {action}
    </View>
  );
}

type PageStateProps = {
  type: keyof typeof PAGE_PINS;
  title: string;
  /** 제목이 한 화면에서 바뀌는 상태. 바뀌면 읽힌다. */
  live?: boolean;
  /** 제목이 이미 말하는 번호("404"). 읽지 않는다. */
  code?: string;
  /** 찾던 플레이어나 클럽의 태그. */
  tag?: string;
  /** 제목과 버튼 줄 사이의 검색 칸. */
  search?: ReactNode;
  /** 버튼 아래에 붉게 알리는 한 줄. */
  status?: string;
  /** 한 줄에 늘어놓는 버튼. */
  actions?: ReactNode;
  /** 맨 아래에 이어지는 줄. */
  children?: ReactNode;
};

/** 화면 전체가 상태인 자리. 바탕 위에 바로 둔다. */
export function PageState({ type, title, live = false, code, tag, search, status, actions, children }: PageStateProps) {
  const colors = useColors();
  const heading = <Text type="title-2" role="heading" align="center">{title}</Text>;
  return (
    <View style={styles.page}>
      <View style={[styles.art, { backgroundColor: colors.surface }]}>
        <GameImage src={PAGE_PINS[type]} style={styles.pagePin} />
      </View>
      {code ? <Text type="label" color="ink-3" aria-hidden>{code}</Text> : null}
      {tag ? <Text type="body-compact-strong" color="ink-2">{tag}</Text> : null}
      {live ? <View {...LIVE}>{heading}</View> : heading}
      {search ? <View style={styles.search}>{search}</View> : null}
      {actions ? <View style={styles.actions}>{actions}</View> : null}
      {status ? (
        <View {...LIVE} style={styles.status}>
          <Icon name="circle-alert" size={16} color={colors.down} />
          <Text type="caption" color="down">{status}</Text>
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  inline: { alignItems: "center", gap: space[12], paddingVertical: space[40], paddingHorizontal: space[16] },
  pin: { width: 64, height: 64 },
  // 띄어쓰기 없이 긴 검색어도 칸 안에서 꺾인다
  message: { maxWidth: "100%" },
  page: { alignItems: "center", gap: space[12], paddingVertical: space[48] },
  art: { alignItems: "center", justifyContent: "center", width: 128, height: 128, borderRadius: radius.pill },
  pagePin: { width: 96, height: 96 },
  search: { flexDirection: "row", gap: space[8], width: "100%", maxWidth: 400 },
  actions: { flexDirection: "row", flexWrap: "wrap", justifyContent: "center", gap: space[8] },
  status: { flexDirection: "row", alignItems: "center", gap: space[4] },
});

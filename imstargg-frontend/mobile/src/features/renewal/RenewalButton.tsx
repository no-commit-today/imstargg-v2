import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { RenewalType } from "@/domains/renewal/model";
import { formatRelativeTime } from "@/lib/time";
import { Button } from "~/ds/Button";
import { useFontScale } from "~/ds/fontScale";
import { Icon } from "~/ds/Icon";
import { Skeleton } from "~/ds/Skeleton";
import { useColors } from "~/ds/Surface";
import { Text } from "~/ds/Text";
import { sizes, space } from "~/ds/tokens";
import { useNow } from "~/platform/useNow";
import { DONE_TEXT, type RenewalView } from "./useRenewalView";

/** 버튼의 이름과 기다리는 동안의 덩어리 폭. 클럽에는 전적이 없다. */
const LOOKS = {
  player: { name: "전적 갱신", buttonWidth: 112, statusWidth: 104 },
  club: { name: "갱신", buttonWidth: 84, statusWidth: 110 },
} as const satisfies Record<RenewalType, object>;

/** 플레이어와 클럽 머리의 주 버튼. */
export function RenewalButton({ type, view }: { type: RenewalType; view: RenewalView }): ReactNode {
  const { state, checked, renew } = view;
  const { name, buttonWidth } = LOOKS[type];
  if (state === "waiting") return <Skeleton shape="avatar" width={buttonWidth} height={sizes["control-h"]} corner={12} />;
  const running = state === "running";
  const retry = state === "delayed" || state === "failed";
  return (
    <Button variant="primary" icon={running ? "loader-circle" : checked ? "check" : "refresh-cw"} busy={running} onPress={renew}>
      {running ? "갱신 중…" : retry ? "다시 시도" : name}
    </Button>
  );
}

const ALERTS = { delayed: "갱신이 지연되고 있어요", failed: "갱신하지 못했어요" } as const;

/** 버튼에 딸린 문구. 30초마다 이것만 다시 그린다. */
export function RenewalStatus({ type, view, align }: { type: RenewalType; view: RenewalView; align: "left" | "right" }): ReactNode {
  const { state, renewedAt } = view;
  const now = useNow();
  const scale = useFontScale();
  const { down } = useColors();
  const side = align === "right" ? styles.right : styles.left;
  if (state === "waiting") {
    return (
      <View style={[side, { paddingVertical: space[2] * scale }]}>
        <Skeleton width={LOOKS[type].statusWidth} height={12} />
      </View>
    );
  }

  const line = (text: string) => <Text type="caption" color="ink-2" align={align === "right" ? "right" : undefined} style={styles.text}>{text}</Text>;
  const time = renewedAt && `최근 업데이트: ${formatRelativeTime(renewedAt, now)}`;
  if (state === "delayed" || state === "failed") {
    return (
      <View style={[styles.lines, side]}>
        <View style={styles.alert}>
          <Icon name="circle-alert" size={16} color={down} />
          {line(ALERTS[state])}
        </View>
        {state === "failed" && time ? line(time) : null}
      </View>
    );
  }
  // 모르는 것을 '없음' 이라고 하지 않는다. 빈칸으로 줄의 자리는 남긴다
  return <View style={side}>{line(state === "done" ? DONE_TEXT : state === "none" ? "최근 업데이트 없음" : (time ?? " "))}</View>;
}

const styles = StyleSheet.create({
  left: { alignItems: "flex-start" },
  right: { alignItems: "flex-end" },
  lines: { gap: space[2] },
  alert: { flexDirection: "row", alignItems: "center", gap: space[4] },
  // 자리가 좁으면 넘치지 않고 꺾인다
  text: { flexShrink: 1 },
});

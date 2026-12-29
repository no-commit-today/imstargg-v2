import type { ReactNode } from "react";
import { View } from "react-native";
import { formatNumber } from "@/lib/format";
import { formatRelativeTime } from "@/lib/time";
import { useFontScale } from "~/ds/fontScale";
import { Skeleton } from "~/ds/Skeleton";
import { Text } from "~/ds/Text";
import { space } from "~/ds/tokens";
import { useNow } from "~/platform/useNow";

type Props = {
  battles: number;
  /** 보이던 패치가 목록에서 사라지면 null. 전투 수만 보인다. */
  lastBattleAt: string | null;
};

/** 통계의 전투 수와 마지막 전투의 시각. 30초마다 이것만 다시 그린다. 놓는 자리와 맞춤은 부르는 쪽이 정한다. */
export function StatsMetaLine({ battles, lastBattleAt }: Props): ReactNode {
  const now = useNow();
  const parts = [`${formatNumber(battles)}전투`];
  if (lastBattleAt !== null) parts.push(`최근 업데이트: ${formatRelativeTime(lastBattleAt, now)}`);
  return <Text type="caption" color="ink-2" aria-label={parts.join(", ")}>{parts.join(" · ")}</Text>;
}

type WaitingProps = {
  width: number;
  /** 보이던 값을 다시 받을 때. 300ms 를 기다리지 않는다. */
  now?: boolean;
};

/** 받는 동안의 전투 수 줄. */
export function WaitingStatsMetaLine({ width, now }: WaitingProps): ReactNode {
  const scale = useFontScale();
  return (
    <View aria-busy style={{ paddingVertical: space[2] * scale }}>
      <Skeleton width={width} height={12} now={now} />
    </View>
  );
}

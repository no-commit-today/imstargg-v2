import type { ComponentProps, ReactNode } from "react";
import { Button } from "~/ds/Button";
import { Card } from "~/ds/Card";
import { Gutter } from "~/ds/Gutter";
import { StateView } from "~/ds/StateView";
import type { Retry } from "~/platform/useRetry";

/** 표의 자리에 서는 상태. */
export function StateCard(props: ComponentProps<typeof StateView>): ReactNode {
  return (
    <Gutter>
      <Card flush><StateView {...props} /></Card>
    </Gutter>
  );
}

/** 패치나 통계를 받지 못했다. */
export function FailureCard({ offline, retrying, retry }: Pick<Retry<unknown>, "offline" | "retrying" | "retry">): ReactNode {
  return (
    <StateCard
      type={offline ? "offline" : "error"}
      message={offline ? "인터넷에 연결되지 않았어요" : "통계를 불러오지 못했어요"}
      action={<Button variant="secondary" busy={retrying} onPress={retry}>다시 시도</Button>}
    />
  );
}

/** 이 조건의 통계가 0줄이다. 기본 조건이면 바꿀 것이 없어 [초기화]가 없다. */
export function NoStatsCard({ isDefault, onReset }: { isDefault: boolean; onReset: () => void }): ReactNode {
  if (isDefault) return <StateCard type="insufficient" message="데이터가 부족해요" />;
  return <StateCard type="no-result" message="해당 조건에 통계 데이터가 없어요" action={<Button variant="secondary" onPress={onReset}>초기화</Button>} />;
}

import type { ReactNode } from "react";
import { Button } from "~/ds/Button";
import { StateView } from "~/ds/StateView";
import type { Retry } from "~/platform/useRetry";

type Props = Pick<Retry<unknown>, "offline" | "retrying" | "retry"> & { message?: string };

/** 카드의 자리에서 받지 못한 것을 알린다. */
export function CardFailure({ offline, retrying, retry, message = "통계를 불러오지 못했어요" }: Props): ReactNode {
  return (
    <StateView
      type={offline ? "offline" : "error"}
      message={offline ? "인터넷에 연결되지 않았어요" : message}
      action={<Button variant="secondary" busy={retrying} onPress={retry}>다시 시도</Button>}
    />
  );
}

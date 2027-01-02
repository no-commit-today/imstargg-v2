import { useQueryClient } from "@tanstack/react-query";
import type { ErrorBoundaryProps } from "expo-router";
import { ScreenError } from "./ScreenFailure";

/** 화면을 그리다 멈췄다. 캐시의 같은 값으로는 다시 멈추므로 보이지 않는 조회를 지우고 다시 그린다. */
export function ScreenCrash({ retry }: ErrorBoundaryProps) {
  const client = useQueryClient();
  const restart = () => {
    client.removeQueries({ type: "inactive" });
    void retry();
  };
  return <ScreenError retrying={false} onRetry={restart} />;
}

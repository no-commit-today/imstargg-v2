import { useMutation } from "@tanstack/react-query";
import { createFeedback } from "@/domains/feedback/api";

/** 의견 보내기. 클라이언트 컴포넌트는 api 값을 직접 가져오지 않고 이 훅으로 쓴다. */
export function useCreateFeedback() {
  return useMutation({ mutationFn: createFeedback });
}

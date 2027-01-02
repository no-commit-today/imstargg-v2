// 위반 예시: useSearchParams 를 헤더 검색 칸 밖에서 쓴다.
import { useSearchParams } from "next/navigation";

export function Bad() {
  return useSearchParams() ? null : null;
}

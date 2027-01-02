import { useRouter, type Href } from "expo-router";
import { useCallback } from "react";

/** 쌓인 화면을 비우고 그 목록으로 간다. 홈과 목록만 남아 목록에서 뒤로 가면 홈이다. */
export function useOpenMenu(): (href: Href) => void {
  const router = useRouter();
  return useCallback(
    (href) => {
      if (router.canDismiss()) router.dismissAll();
      // 홈에서 빠르게 두 번 눌러도 한 장이다
      router.navigate(href);
    },
    [router],
  );
}

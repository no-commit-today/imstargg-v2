import { useEffect, useState, type RefObject } from "react";
import type { HostInstance } from "react-native";
import { useOverlayRoot } from "./OverlayRoot";
import type { Anchor } from "./place";

/** 누른 자리에 뜨는 창을 여닫는다. 열려 있는 동안 anchor 가 그 자리다. */
export function useAnchor(opener: RefObject<HostInstance | null>) {
  const { measure } = useOverlayRoot();
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const close = () => setAnchor(null);
  // 멈춘 화면은 상태를 간직한다. 비우지 않으면 돌아왔을 때 창이 열린다
  useEffect(() => () => setAnchor(null), []);
  return { anchor, open: () => setAnchor(measure(opener.current)), close };
}

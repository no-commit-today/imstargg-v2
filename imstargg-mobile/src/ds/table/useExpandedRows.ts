import { useCallback, useState } from "react";

type ExpandedRows = {
  isExpanded: (key: string) => boolean;
  toggle: (key: string) => void;
  /** 바뀔 때마다 새것이라 목록이 줄을 다시 그리게 넘길 수 있다. */
  expanded: ReadonlySet<string>;
};

/** 펼친 줄. 목록이 화면 밖의 줄을 떼어 내므로 줄이 아니라 화면이 가진다. */
export function useExpandedRows(): ExpandedRows {
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set());
  const toggle = useCallback(
    (key: string) =>
      setExpanded((now) => {
        const next = new Set(now);
        if (!next.delete(key)) next.add(key);
        return next;
      }),
    [],
  );
  return { isExpanded: (key) => expanded.has(key), toggle, expanded };
}

import { createContext, use, useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { AccessibilityInfo, BackHandler, Keyboard, Platform, StyleSheet, View, type HostInstance } from "react-native";
import type { Anchor } from "./place";

type OverlayEntry = {
  id: string;
  node: ReactNode;
  onClose: () => void;
  /** 연 버튼. 닫히면 읽기 초점이 돌아간다. */
  opener: RefObject<HostInstance | null>;
  /** 열리면 읽기 초점이 갈 곳. */
  start?: RefObject<HostInstance | null>;
};

type OverlayRootValue = {
  put: (entry: OverlayEntry) => void;
  remove: (id: string) => void;
  /** 뿌리 안에서 이 요소가 놓인 자리. 멈춘 화면의 요소는 자리가 없다. */
  measure: (target: HostInstance | null) => Anchor | null;
};

const OverlayRootContext = createContext<OverlayRootValue | null>(null);

export function useOverlayRoot(): OverlayRootValue {
  const value = use(OverlayRootContext);
  if (!value) throw new Error("OverlayRoot 안에서만 창을 연다");
  return value;
}

/**
 * 읽기 초점을 옮긴다. 안드로이드는 이 부름을 바로 줄에 세우는데, 바뀐 화면은 지금 도는 일이 끝나야 그 줄에 선다.
 * 바로 부르면 아직 없거나 가려진 뷰에 닿으므로 다음 차례로 미룬다. 그사이 사라진 것으로는 보내지 않는다.
 */
function moveReader(target: RefObject<HostInstance | null> | undefined, stayed = () => true) {
  if (!target || Platform.OS === "web") return;
  setTimeout(() => {
    if (target.current && stayed()) AccessibilityInfo.sendAccessibilityEvent(target.current, "focus");
  });
}

type OverlayRootProps = {
  /** 지금 화면의 주소. 바뀌면 열린 창을 모두 닫는다. */
  location: string;
  children: ReactNode;
};

/** 앱 전체를 감싼다. 떠 있는 창은 모두 이 안의 맨 위에 그린다. */
export function OverlayRoot({ location, children }: OverlayRootProps) {
  const root = useRef<HostInstance>(null);
  const [entries, setEntries] = useState<readonly OverlayEntry[]>([]);
  const value = useMemo<OverlayRootValue>(
    () => ({
      put: (entry) =>
        setEntries((before) => (before.some(({ id }) => id === entry.id) ? before.map((old) => (old.id === entry.id ? entry : old)) : [...before, entry])),
      remove: (id) => setEntries((before) => before.filter((entry) => entry.id !== id)),
      measure: (target) => {
        if (!target) return null;
        const area = root.current!.getBoundingClientRect();
        const box = target.getBoundingClientRect();
        return {
          box: { x: box.x - area.x, y: box.y - area.y, width: box.width, height: box.height },
          area: { width: area.width, height: area.height },
        };
      },
    }),
    [],
  );

  const latest = useRef(entries);
  useEffect(() => {
    latest.current = entries;
  }, [entries]);

  const closeAll = useCallback(() => latest.current.forEach(({ onClose }) => onClose()), []);
  const shownLocation = useRef(location);
  useEffect(() => {
    shownLocation.current = location;
    // 이 주소를 떠날 때 부른다
    return closeAll;
  }, [location, closeAll]);

  const open = entries.length > 0;
  useEffect(() => {
    if (!open || Platform.OS !== "android") return;
    // 나중에 등록한 것이 먼저 불린다. 라우터는 앱을 켤 때 등록하므로 열려 있는 동안은 늘 여기가 먼저다
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      latest.current.at(-1)?.onClose();
      return true;
    });
    return () => subscription.remove();
  }, [open]);

  return (
    <OverlayRootContext value={value}>
      <View ref={root} style={styles.root} collapsable={false}>
        {/* collapsable 을 켜 두면 aria-hidden 이 바뀔 때마다 안드로이드가 화면 전체의 네이티브 뷰를 떼었다 다시 붙인다 */}
        <View style={styles.root} collapsable={false} aria-hidden={open}>
          {children}
        </View>
        {entries.map((entry, i) => (
          <Layer key={entry.id} entry={entry} covered={i < entries.length - 1} shownLocation={shownLocation} />
        ))}
      </View>
    </OverlayRootContext>
  );
}

type LayerProps = { entry: OverlayEntry; covered: boolean; shownLocation: RefObject<string> };

/** 창 하나가 쓰는 화면 한 겹. */
function Layer({ entry, covered, shownLocation }: LayerProps) {
  const { node, onClose, opener, start } = entry;
  // 안드로이드의 창은 키보드가 떠도 줄지 않아 내용이 키보드 뒤에 깔린다
  useEffect(() => Keyboard.dismiss(), []);
  useEffect(() => {
    const openedAt = shownLocation.current;
    const stayed = () => shownLocation.current === openedAt;
    moveReader(start);
    // 이동했으면 연 버튼은 가려진 앞 화면에 있다
    return () => moveReader(opener, stayed);
  }, [start, opener, shownLocation]);
  return (
    <View style={StyleSheet.absoluteFill} collapsable={false} aria-hidden={covered} onAccessibilityEscape={onClose}>
      {node}
    </View>
  );
}

const styles = StyleSheet.create({ root: { flex: 1 } });

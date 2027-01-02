import { onlineManager } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";

const subscribe = (onChange: () => void) => onlineManager.subscribe(onChange);
const isOnline = () => onlineManager.isOnline();

/** 기기에 연결이 있는가. */
export function useIsOnline(): boolean {
  return useSyncExternalStore(subscribe, isOnline);
}

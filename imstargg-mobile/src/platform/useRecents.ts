import { useSyncExternalStore } from "react";
import type { RecentEntry } from "@/lib/recentEntry";
import { getRecents, subscribeRecents } from "./recents";

/** 최근 검색. 더하거나 지우면 다시 그린다. */
export const useRecents = (): readonly RecentEntry[] => useSyncExternalStore(subscribeRecents, getRecents);

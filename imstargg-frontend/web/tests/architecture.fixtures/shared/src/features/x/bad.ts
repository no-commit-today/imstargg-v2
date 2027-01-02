// 위반 예시: 웹의 타입 · 웹의 기능 파일 · 외부 패키지.
import type { StoreEntry } from "@/web/store";
import type { WebOnly } from "@/features/x/webOnly";
import type { ReactNode } from "react";

export const bad = (e: StoreEntry, n: WebOnly, r: ReactNode) => [e, n, r];

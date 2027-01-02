// 위반 예시: web 타입 · 목록 밖의 파일 · 외부 패키지.
import type { StoreEntry } from "../../web/store";
import type { NotListed } from "./notListed";
import type { ReactNode } from "react";

export const bad = (e: StoreEntry, n: NotListed, r: ReactNode) => [e, n, r];

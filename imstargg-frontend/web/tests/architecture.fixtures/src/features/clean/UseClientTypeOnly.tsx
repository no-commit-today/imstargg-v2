"use client";

// 허용 예시: use client 파일이 api 의 타입만 부른다.
import type { PlayerDto } from "../../domains/player/api";

export function UseClientTypeOnly(p: PlayerDto) {
  return p.tag;
}

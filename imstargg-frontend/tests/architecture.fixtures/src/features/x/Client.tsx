"use client";

// 위반 예시: use client 파일이 domains/*/api 의 값을 부른다.
import { fetchPlayer } from "../../domains/player/api";

export function Client() {
  return fetchPlayer();
}

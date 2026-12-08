// 위반 예시: shell 이 domains/*/api 를 (타입만이어도) 부른다.
import type { PlayerDto } from "../domains/player/api";

export const ApiType = (p: PlayerDto) => p.tag;

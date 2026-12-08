// 위반 예시: 순환 import.
import { b } from "./cycleB";

export const a = () => b;

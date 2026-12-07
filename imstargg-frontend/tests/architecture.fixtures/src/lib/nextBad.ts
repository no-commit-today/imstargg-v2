// 위반 예시: rethrow.ts 말고 lib 에서 next 를 부른다.
import Link from "next/link";

export const nextBad = Link;

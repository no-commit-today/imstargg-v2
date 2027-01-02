// 위반 예시: lib 이 상대 경로로 app 을 부른다.
import { home } from "../../../app/page";

export const leak = home;

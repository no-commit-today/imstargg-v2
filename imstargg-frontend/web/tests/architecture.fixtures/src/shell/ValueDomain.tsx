// 위반 예시: shell 이 domains 의 값을 부른다.
import { brawlerName } from "../domains/brawler/model";

export const ValueDomain = () => brawlerName(1);

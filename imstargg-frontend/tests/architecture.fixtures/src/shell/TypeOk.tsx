// 허용 예시: shell 이 domains 모델의 타입만 부른다.
import type { BrawlerModel } from "../domains/brawler/model";

export const TypeOk = (b: BrawlerModel) => b.id;

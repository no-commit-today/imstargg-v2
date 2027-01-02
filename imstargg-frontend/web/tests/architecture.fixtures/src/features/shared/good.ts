// 깨끗한 예시: lib · domains 와 목록 안의 파일만 부른다.
import type { BrawlerModel } from "../../domains/brawler/model";
import { okValue } from "../../lib/okValue";
import { goodToo } from "./goodToo";

export const good = (b: BrawlerModel) => [b, okValue, goodToo];

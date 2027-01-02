// 깨끗한 예시: lib · domains · 같은 기능의 규칙 파일과, 앱마다 갈아 끼우는 파일만 부른다.
import type { BrawlerModel } from "@/domains/brawler/model";
import { rethrow } from "@/lib/http/rethrow";
import { okValue } from "@/lib/okValue";
import { goodToo } from "./goodToo";

export const good = (b: BrawlerModel) => [b, okValue, goodToo, rethrow];

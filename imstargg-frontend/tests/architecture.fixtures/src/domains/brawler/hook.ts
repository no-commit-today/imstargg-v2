// 위반 예시: queries.ts 가 아닌 파일이 react-query 를 부른다.
import { useQuery } from "@tanstack/react-query";

export const hook = useQuery;

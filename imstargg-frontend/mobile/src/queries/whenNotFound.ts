import { isNotFound } from "@/lib/http/errors";

/** 404 만 그 값으로 바꾸고 나머지 오류는 그대로 던진다. */
export const whenNotFound =
  <T>(value: T) =>
  (error: unknown): T => {
    if (isNotFound(error)) return value;
    throw error;
  };

import type { Page } from "@playwright/test";

/**
 * 미리보기의 목록이 다음 묶음의 줄을 기기처럼 시계로 그리게 한다.
 * react-native-web 은 크로미움이 한가할 때를 기다리는데, 새 그림이 없으면 몇 초씩 불리지 않아 줄이 모자란 채 멈춘다.
 */
export const drawRowsByTimer = (page: Page): Promise<unknown> =>
  page.addInitScript(() => void Object.defineProperty(window, "requestIdleCallback", { value: undefined }));

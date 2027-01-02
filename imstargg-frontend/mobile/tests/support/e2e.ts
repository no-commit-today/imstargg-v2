import { expect, test as base } from "@playwright/test";
import { serveImages } from "./images";
import { drawRowsByTimer } from "./lists";

/** 화면이 바깥에 닿지 않는 시험. 운영의 그림은 저장소의 것으로 답하고, 그 밖의 바깥 요청이 하나라도 있으면 실패한다. 시험이 건 `page.route` 에서 이어 보낼 때는 `fallback` 이다(`continue` 는 이 막기를 건너뛴다). */
const test = base.extend({
  page: async ({ page, context }, run) => {
    const outside: string[] = [];
    // 새 창의 요청까지 본다
    await context.route(
      ({ protocol, hostname }) => /^https?:$/.test(protocol) && hostname !== "127.0.0.1",
      (route) => {
        outside.push(route.request().url());
        return route.abort();
      },
    );
    await serveImages(page, { blank: true });
    await drawRowsByTimer(page);
    await run(page);
    expect(outside, "바깥으로 나간 요청").toEqual([]);
  },
});

export { expect, test };

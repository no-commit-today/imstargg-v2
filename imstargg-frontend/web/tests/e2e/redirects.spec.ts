import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

/**
 * 옛 주소 넷(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 8절 · 13절)은 새 주소로 영구(308) 넘기고 쿼리를 그대로 넘긴다(next.config 의 permanent: true). 넘기기를 따라가지 않고(`maxRedirects: 0`)
 * 상태와 Location 을 본다. Location 은 상대 주소일 수 있어 사이트 주소에 맞춰 풀어 경로 · 쿼리를 따로 비교한다.
 */

const TAGS = JSON.parse(readFileSync(path.join(__dirname, "../../../shared/tests/fixtures/api/tags.json"), "utf8")) as Record<string, string>;
const BASE = "http://127.0.0.1:3100";
const OLD = [
  { from: "/players", to: "/rankings" },
  { from: "/clubs", to: "/rankings/clubs" },
  { from: "/players/search", to: "/search" },
  { from: "/clubs/search", to: "/search" },
];

const locationOf = (headers: Record<string, string>) => new URL(headers["location"] ?? "", BASE);

for (const { from, to } of OLD) {
  test(`${from} → 308 ${to}`, async ({ request }) => {
    const res = await request.get(from, { maxRedirects: 0 });
    expect(res.status()).toBe(308);
    const location = locationOf(res.headers());
    expect(location.pathname).toBe(to);
    expect(location.search).toBe("");
  });
}

test("쿼리를 그대로 넘긴다: /players/search?q=x → /search?q=x, #태그 · 한글 · 다른 키도 그대로", async ({ request }) => {
  const cases = [
    { from: "/players/search?q=x", to: "/search", key: "q", value: "x" },
    { from: `/clubs/search?q=${encodeURIComponent(TAGS.clubOk)}`, to: "/search", key: "q", value: TAGS.clubOk },
    { from: `/players/search?q=${encodeURIComponent("다")}`, to: "/search", key: "q", value: "다" },
    { from: "/players?country=kr", to: "/rankings", key: "country", value: "kr" },
    { from: "/clubs?country=kr", to: "/rankings/clubs", key: "country", value: "kr" },
  ];
  for (const c of cases) {
    const res = await request.get(c.from, { maxRedirects: 0 });
    expect(res.status(), c.from).toBe(308);
    const location = locationOf(res.headers());
    expect(location.pathname, c.from).toBe(c.to);
    expect(location.searchParams.get(c.key), c.from).toBe(c.value);
  }
});

test("넘긴 곳까지 따라가면 200 이고, /players/[tag] · /clubs/[tag] 는 넘기지 않는다", async ({ request }) => {
  const followed = await request.get(`/players/search?q=${encodeURIComponent("다")}`);
  expect(followed.status()).toBe(200);
  const final = new URL(followed.url());
  expect(final.pathname).toBe("/search");
  expect(final.searchParams.get("q")).toBe("다");
  for (const detail of [`/players/${encodeURIComponent(TAGS.playerOk)}`, `/clubs/${encodeURIComponent(TAGS.clubOk)}`]) {
    const res = await request.get(detail, { maxRedirects: 0 });
    expect(res.status(), detail).toBe(200);
  }
});

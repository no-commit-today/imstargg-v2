import clubs from "@fixtures/clubs.json";
import rankedEvents from "@fixtures/events/ranked.json";
import rotation from "@fixtures/events/rotation.json";
import playerBattles from "@fixtures/player-battles.json";
import brawlerRankings from "@fixtures/rankings/brawlers.json";
import clubRankings from "@fixtures/rankings/clubs.json";
import playerRankings from "@fixtures/rankings/players.json";
import tags from "@fixtures/tags.json";
import type { Locator, Page } from "@playwright/test";
import { COLT_PATH, waitForBrawler } from "../support/brawlers";
import { expect, test } from "../support/e2e";
import { overflowing, overlapping, touchTargets } from "../support/layout";
import { pick, waitForImages } from "../support/screen";

// 도는 꺾쇠는 잴 때마다 상자가 다르다
test.use({ contextOptions: { reducedMotion: "reduce" } });

const playerPath = (tag: string) => `/players/${encodeURIComponent(tag)}`;
const clubPath = (tag: string) => `/clubs/${encodeURIComponent(tag)}`;
const CLUB = clubs.content.find(({ tag }) => tag === tags.clubOk)!;

/** 지금 화면의 것. 아래에 깔린 화면의 것은 가려져 있다. */
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).filter({ visible: true });
const link = (page: Page, name: string | RegExp) => page.getByRole("link", { name }).filter({ visible: true });
const heading = (page: Page, name: string) => page.getByRole("heading", { name, exact: true }).filter({ visible: true });
const battles = (page: Page) => page.getByTestId("battle");
/** 끝이 트로피인 줄: 클럽의 멤버와 검색에서 찾은 플레이어 · 클럽. */
const people = (page: Page) => page.getByRole("link", { name: /, 트로피 [\d,]+$/ }).filter({ visible: true });
/** 브롤러 목록과 결과형 이벤트의 줄. */
const brawlers = (page: Page) => page.getByRole("link", { name: /, 티어 ., 승률 / }).filter({ visible: true });
const ranks = (page: Page) => page.getByRole("link", { name: /^\d+위, / }).filter({ visible: true });
const scroller = (page: Page) => page.getByTestId("scroll").filter({ visible: true });

/** 머리의 값은 저마다 온다. 갱신한 시각까지 기다린다. */
const headDone = (page: Page) => expect(page.getByText("최근 업데이트: 방금 전")).toBeVisible();

/** 플레이어가 다 오고 한 쪽의 전투가 다 그려지면 경쟁전 · 트로피전 · 솔로 쇼다운을 펼친다. 아래부터 눌러야 펼친 것이 다음 줄을 밀지 않는다. */
async function openBattles(page: Page) {
  await headDone(page);
  await expect(page.getByRole("tab", { name: "브롤러 14/109" })).toBeVisible();
  await expect(page.getByText(/^상위 /)).toHaveCount(2);
  await expect(battles(page)).toHaveCount(25);
  for (const i of [5, 1, 0]) await battles(page).nth(i).getByRole("button").click();
  await expect(page.getByTestId("battle-detail")).toHaveCount(3);
}

type Look = {
  name: string;
  path: string;
  /** 주소를 열기 전에 할 일. */
  before?: (page: Page) => Promise<unknown>;
  /** 다 보일 때까지 기다리고, 펼칠 것을 펼친다. */
  ready: (page: Page) => Promise<unknown>;
  /** 재야 할 누르는 것. */
  targets: readonly string[];
  /** 한 화면보다 긴 것의 마지막 누르는 것. 이름의 앞부분이면 된다. */
  end?: string;
  /** 연 창. 겹친 것을 화면이 아니라 이 안에서 본다. */
  dialog?: true;
};
/** 저마다의 파일이 보지 않는 모습. 홈 · 검색 · 브롤러 탭의 것은 그 파일에 있다. */
const LOOKS: readonly Look[] = [
  {
    name: "배틀 탭",
    path: playerPath(tags.playerOk),
    ready: openBattles,
    targets: [`태그 ${tags.playerOk} 복사`, "전적 갱신", `클럽 ${CLUB.name}`, "더 보기", "모드별 승률"],
    end: "모드별 승률",
  },
  {
    name: "모두 편 클럽",
    path: clubPath(tags.clubOk),
    ready: async (page) => {
      await headDone(page);
      await button(page, "더 보기").click();
      await button(page, "클럽 소개").click();
      await expect(page.getByText(CLUB.description)).toBeVisible();
      await expect(people(page)).toHaveCount(CLUB.members.length);
    },
    targets: ["갱신", "트로피 분포", "역할 정렬", "클럽 소개"],
    end: "클럽 소개",
  },
  {
    name: "줄을 펼친 브롤러 목록",
    path: "/brawlers",
    ready: async (page) => {
      // 밴률까지 보이는 구간이다
      await pick(page, "티어 구간", "마스터+");
      await expect(brawlers(page)).toHaveCount(107);
      for (const name of ["콜트", "선더 프로그"]) await button(page, `${name} 더 보기`).click();
      await expect(page.getByTestId("row-detail").getByText("밴률")).toHaveCount(2);
      await expect(page.getByTestId("row-detail").getByRole("link")).toHaveCount(6);
    },
    targets: ["티어 구간, 마스터+", "역할, 전체 역할", "브롤러 이름 검색", "티어 정렬, 내림차순", "승률 정렬", "콜트 더 보기", "밴률 설명", "빈스"],
    end: "크로우 더 보기",
  },
  {
    name: "브롤러 상세",
    path: COLT_PATH,
    ready: waitForBrawler,
    targets: ["콜트 정보", "티어 구간, 트로피 1,000+", "이기는 법", "3인 조합", "콜트에게 어려운 상대 전체 보기", "조합 승률 설명", "이벤트 2개 더 보기", "트로피 구간, 브롤러 1,000+", "보유율 설명", "기어 4개 더 보기"],
    end: "콜트 랭킹 TOP 5",
  },
  {
    name: "모두 편 브롤러 상세",
    path: COLT_PATH,
    ready: async (page) => {
      await waitForBrawler(page);
      await button(page, /^기어 \d+개 더 보기$/).click();
      await button(page, "콜트 랭킹 TOP 5").click();
      await expect(page.getByRole("link", { name: /^\d위, / }).filter({ visible: true })).toHaveCount(5);
      await page.getByRole("radio", { name: "3인 조합" }).click();
      await pick(page, "티어 구간", "마스터+");
      await expect(page.getByText("경쟁전 맵").filter({ visible: true })).toBeVisible();
      await button(page, /^이벤트 \d+개 더 보기$/).click();
      await expect(page.getByTestId("key-card").filter({ visible: true }).getByText("밴률")).toBeVisible();
      await expect(scroller(page).locator('[aria-busy="true"]')).toHaveCount(0);
    },
    targets: ["밴률 설명", "빈스", "이벤트 접기", "기어 접기", "국가, 글로벌", "전체 랭킹"],
  },
  {
    name: "이벤트 목록",
    path: "/events",
    ready: (page) => expect(scroller(page).getByRole("link")).toHaveCount(rotation.content.length + rankedEvents.content.length),
    targets: ["평행선, 핫존"],
    end: "벨스 락, 녹아웃",
  },
  {
    name: "줄을 펼친 결과형 이벤트",
    // 로테이션과 경쟁전에 모두 있어 칩이 둘이다
    path: "/events/15000007",
    ready: async (page) => {
      // 밴률까지 보이는 구간이다
      await pick(page, "티어 구간", "마스터+");
      await expect(brawlers(page)).toHaveCount(109);
      for (const name of ["콜트", "선더 프로그"]) await button(page, `${name} 더 보기`).click();
      await expect(page.getByTestId("row-detail").getByText("밴률")).toHaveCount(2);
    },
    targets: ["롤라, 전체 대비 +8.8%p", "티어 구간, 마스터+", "패치, 11월 11일 패치", "티어 정렬, 내림차순", "승률 정렬", "콜트 더 보기", "밴률 설명", "전체 대비 설명"],
    end: "진 더 보기",
  },
  {
    name: "순위형 이벤트",
    path: "/events/15000959",
    ready: (page) => expect(link(page, /, 평균 순위 /)).toHaveCount(109),
    targets: ["티어 구간, 트로피 1,000+", "평균 순위 정렬, 오름차순", "평균 순위 설명"],
    end: "지지, ",
  },
  {
    name: "플레이어 랭킹",
    path: "/rankings",
    ready: (page) => expect(ranks(page)).toHaveCount(playerRankings.content.length),
    targets: ["플레이어", "클럽", "브롤러별", "국가, 글로벌"],
    end: "50위, ",
  },
  {
    name: "클럽 랭킹",
    path: "/rankings/clubs",
    ready: (page) => expect(ranks(page)).toHaveCount(clubRankings.content.length),
    targets: ["플레이어", "클럽", "브롤러별", "국가, 글로벌"],
    end: "30위, ",
  },
  {
    name: "브롤러별 랭킹",
    path: "/rankings/brawlers",
    ready: (page) => expect(ranks(page)).toHaveCount(brawlerRankings.content.length),
    targets: ["플레이어", "클럽", "브롤러별", "국가, 글로벌", "브롤러, 쉘리"],
    end: "50위, ",
  },
  {
    name: "소개",
    path: "/about",
    ready: (page) => expect(page.getByText(/^버전 \d/)).toBeVisible(),
    targets: ["오픈소스 라이선스", "소개", "이용약관", "개인정보처리방침", "의견 보내기"],
    end: "Supercell's Fan Content Policy",
  },
  {
    name: "보내지 못한 의견 창",
    path: "/about",
    before: (page) => page.route("**/v1/feedback", (route) => route.fulfill({ status: 503 })),
    ready: async (page) => {
      await button(page, "의견 보내기").last().click();
      await page.getByRole("radio", { name: "매우 불만족" }).click();
      await page.getByRole("textbox", { name: "의견" }).fill("콜트로 이겼는데 전적에는 졌다고 나와요.");
      await button(page, "보내기").last().click();
      await expect(page.getByText("의견을 보내지 못했어요")).toBeVisible();
    },
    targets: ["닫기", "매우 만족", "만족", "보통", "불만족", "매우 불만족", "의견", "보내기"],
    dialog: true,
  },
  {
    name: "라이선스 창",
    path: "/about",
    ready: async (page) => {
      await button(page, "오픈소스 라이선스").click();
      await expect(page.getByTestId("dialog").getByRole("heading", { name: "MIT", exact: true })).toBeVisible();
    },
    targets: ["닫기"],
    dialog: true,
  },
  { name: "멤버가 없는 클럽", path: clubPath(tags.clubEmpty), ready: (page) => expect(page.getByText("클럽 멤버가 없어요")).toBeVisible(), targets: ["클럽 소개"] },
  // 다른 시험이 불러오지 않는 태그다
  {
    name: "없는 플레이어",
    path: playerPath(tags.tagNeither),
    ready: (page) => expect(heading(page, "플레이어 기록이 아직 없어요")).toBeVisible(),
    targets: [`${tags.tagNeither} 플레이어 불러오기`, "홈으로", "태그 찾는 법"],
  },
  {
    name: "없는 클럽",
    path: clubPath(tags.tagNeither),
    ready: (page) => expect(heading(page, "클럽 기록이 아직 없어요")).toBeVisible(),
    targets: [`${tags.tagNeither} 클럽 불러오기`, "홈으로", "태그 찾는 법"],
  },
  { name: "태그 꼴이 아닌 주소", path: "/players/abc!", ready: (page) => expect(heading(page, "게임에 없는 플레이어 태그예요")).toBeVisible(), targets: ["플레이어 태그", "다시 검색"] },
  { name: "없는 주소", path: "/nope", ready: (page) => expect(heading(page, "페이지를 찾을 수 없어요")).toBeVisible(), targets: ["홈으로"] },
  {
    name: "받지 못한 플레이어",
    path: playerPath(tags.playerOk),
    before: (page) => page.route("**/v1/**", (route) => route.fulfill({ status: 503 })),
    ready: (page) => expect(heading(page, "문제가 발생했어요")).toBeVisible(),
    targets: ["다시 시도", "홈으로"],
  },
  {
    name: "연결 없음",
    path: playerPath(tags.playerOk),
    // 길까지 끊으면 앱도 받지 못한다
    before: (page) => page.addInitScript(() => void Object.defineProperty(navigator, "onLine", { value: false })),
    ready: (page) => expect(heading(page, "인터넷에 연결되지 않았어요")).toBeVisible(),
    targets: ["다시 시도"],
  },
];

/**
 * … 로 줄어도 되는 글. 전투의 첫 줄은 좁으면 맵부터 줄고, 폭 360 에 글자를 키우면 맵의 자리가 없어져 모드까지 준다.
 * 브롤러 목록과 이벤트의 표는 이름 다섯만 줄어든다. 폭 360 에 글자를 키우면 픽률의 열이 빠져 다 들고, 순위형은 빠질 열이 없어 그때 준다.
 * 이벤트의 카드는 폭 360 이거나 글자를 키우면 긴 맵과 모드의 이름이 준다. 폭 360 에 글자를 키우면 한 줄에 둘이라 다 든다.
 */
const ELLIPSIZED = new Set([
  CLUB.name,
  ...playerBattles.content.flatMap(({ event, teams }) => [event?.mapName.ko, ...teams.flat().map(({ name }) => name)]),
  "바스켓 브롤",
  "바운티",
  "다이너마이크",
  "래리 & 로리",
  "선더 프로그",
  "스프라우트",
  "코델리우스",
  "5대5 클린 아웃",
  "트리오 쇼다운",
  "대형 전투 분지",
  "수천 걸음의 여정",
  "타오르는 불사조",
  ...brawlerRankings.content.slice(0, 5).map(({ player }) => player.clubName),
]);
/** 숫자가 들었지만 폭 320 에서 줄어도 되는 글: 픽스처의 이름('하늘 모임 1')과, 줄 아는 클럽 멤버의 태그. */
const NAMES_AT_320 = new Set([
  ...ELLIPSIZED,
  ...CLUB.members.flatMap(({ name, tag }) => [name, tag]),
  ...clubRankings.content.map(({ name }) => name),
  ...[...playerRankings.content, ...brawlerRankings.content].flatMap(({ player }) => [player.name, player.clubName]),
]);
/** 끝이 잘린 값(숫자 · 태그). 이름은 줄어도 읽히지만 값은 틀리게 읽힌다. */
const cutValues = (lines: string[]) =>
  lines.filter((line) => {
    const value = /^말줄임 .* "(.*\d.*)"$/.exec(line)?.[1];
    return value !== undefined && !NAMES_AT_320.has(value);
  });
/** 줄어도 되는 글을 뺀 넘침. 넓고 글자가 작으면 줄어드는 글이 없어야 한다(`strict`). */
const overflows = async (page: Page, strict = false) => (await page.evaluate(overflowing)).filter((line) => strict || !ELLIPSIZED.has(/^말줄임 .* "(.+)"$/.exec(line)?.[1] ?? ""));
/** 폭 320 에서 넘치거나 겹치거나 잘리는 줄 아는 것: 무승부인 경쟁전의 날짜(그 폭의 첫 줄을 정하면 뺀다), 승률에 걸치는 3인 조합의 둘째 초상, 펼친 전투의 파워. */
const KNOWN_AT_320 = /^말줄임 battle-detail "· P\d+"$|^칸 밖 (battle "[\d.]+"|section-matchups "" 10\.0px)|^(버튼 ""|그림) × "[\d.]+%" 3\.0 ×/;
/** 칸 위에 그림을 얹은 것: 스타플레이어의 별, 한 그림으로 읽히는 배지와 고리, 이벤트의 맵과 그 위의 남은 시간(머리는 색 면 위의 맵까지). */
const BADGES = '[data-testid="star-player"], [role="img"], [data-testid="hero-map"], [data-testid="card-map"]';
/** 일부러 겹친 것: 색 면이나 물결 위의 초상(머리 · 표). 글자를 키우면 순위 배지에 변동의 줄 상자가 1 걸치는데, 글자는 닿지 않는다. */
const LAYERED = /^그림 × 그림 (155\.6 × 96\.0|52\.0 × 32\.0)$|^덩어리 × "(신규|[▲▼]\d+)" [\d.]+ × 1\.0$/;
const overlaps = async (page: Page, root = scroller(page)) => (await root.evaluate(overlapping, BADGES)).filter((line) => !LAYERED.test(line));

for (const { name, path, before, ready, targets: wanted, end, dialog } of LOOKS) {
  const rootOf = (page: Page) => (dialog ? page.getByTestId("dialog") : scroller(page));
  test(`${name}: 다섯 조합에서 넘치지 않고 겹치지 않고 누르는 범위가 48 이상이다`, async ({ page }) => {
    await before?.(page);
    // 402 는 iOS 시안의 폭이다
    for (const [width, scale] of [[360, 1], [360, 1.3], [402, 1], [412, 1], [412, 1.3]] as const) {
      const where = `폭 ${width} · 글자 ${scale}배`;
      // 화면에 잘린 것은 재지 않으므로 다 보이게 늘린다
      await page.setViewportSize({ width, height: 6000 });
      await page.goto(`${path}?font-scale=${scale}`);
      await ready(page);
      expect.soft(await overflows(page, width === 412 && scale === 1), where).toEqual([]);
      expect.soft(await overlaps(page, rootOf(page)), where).toEqual([]);
      const targets = await page.evaluate(touchTargets);
      expect.soft(targets.map((one) => one.name), where).toEqual(expect.arrayContaining([...wanted]));
      expect.soft(targets.filter((one) => one.width < 48 || one.height < 48), where).toEqual([]);
      if (!end) continue;
      // 끝까지 내리면 마지막 것이 화면의 끝에 가리지 않고 눌린다
      await page.setViewportSize({ width, height: 780 });
      await scroller(page).evaluate((el) => void (el.scrollTop = el.scrollHeight));
      await expect(button(page, end).or(link(page, end))).toBeInViewport({ ratio: 1 });
      const last = (await page.evaluate(touchTargets)).find((one) => one.name.startsWith(end))!;
      // 브라우저의 스크롤은 정수까지만 내려가 끝이 1 이 안 되게 잘린다
      expect.soft(Math.round(last.height), where).toBeGreaterThanOrEqual(48);
    }
  });

  test(`${name}: 폭 320 · 1.3배에서 잘린 값과 칸 밖으로 나간 것과 겹친 것이 없고 누르는 범위가 48 이상이다`, async ({ page }) => {
    await before?.(page);
    await page.setViewportSize({ width: 320, height: 6000 });
    await page.goto(`${path}?font-scale=1.3`);
    await ready(page);
    const lines = await page.evaluate(overflowing);
    const over = lines.filter((line) => line.startsWith("칸 밖"));
    expect.soft([...cutValues(lines), ...over, ...(await overlaps(page, rootOf(page)))].filter((line) => !KNOWN_AT_320.test(line))).toEqual([]);
    expect.soft((await page.evaluate(touchTargets)).filter((one) => one.width < 48 || one.height < 48)).toEqual([]);
  });
}

/** 이것이 놓인 면(바탕을 칠한 가장 가까운 상자)의 왼쪽과 오른쪽 끝. */
const faceOf = (one: Locator) =>
  one.evaluate((el) => {
    let face = el;
    while (/^rgba\(.+, 0\)$/.test(getComputedStyle(face).backgroundColor)) face = face.parentElement!;
    const { left, right } = face.getBoundingClientRect();
    return [left, right];
  });

test("폭 800 에서 띠는 끝까지, 내용은 600 안의 가운데다", async ({ page }) => {
  /** 화면 끝까지, 좌우 여백 16 을 뺀 600, 그 안의 전투 줄. */
  const [FULL, CONTENT, BATTLE] = [[0, 800], [116, 684], [124, 676]];
  const header = page.getByTestId("header").filter({ visible: true });
  await page.setViewportSize({ width: 800, height: 1280 });

  // 움직임을 줄이면 흐르지 않고 손으로 미는 줄이다
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const top = page.getByRole("link", { name: /, 승률 / });
  await expect(top).toHaveCount(3);
  expect(await faceOf(header)).toEqual(FULL);
  expect(await faceOf(page.getByTestId("home-hero"))).toEqual(FULL);
  expect(await faceOf(page.getByTestId("footer"))).toEqual(FULL);
  const [first, last] = [(await top.first().boundingBox())!, (await top.last().boundingBox())!];
  expect([first.x, last.x + last.width]).toEqual(CONTENT);
  // 흐르는 줄은 여백 없이 600 에서 잘린다
  const rail = page.getByTestId("rail");
  expect(await rail.boundingBox()).toMatchObject({ x: 100, width: 600 });
  await expect(rail).toHaveCSS("overflow", "hidden");

  await page.goto("/search");
  const recents = page.getByTestId("search-panel");
  expect(await faceOf(recents)).toEqual(FULL);
  expect((await recents.getByRole("heading", { name: "최근 검색" }).boundingBox())!.x).toBe(CONTENT[0]);
  await page.goto(`/search?q=${encodeURIComponent("다")}`);
  await expect(people(page).first()).toBeVisible();
  for (const title of ["브롤러", "이벤트", "플레이어"]) expect(await faceOf(heading(page, title)), title).toEqual(CONTENT);

  await page.goto(playerPath(tags.playerOk));
  await expect(battles(page).first()).toBeVisible();
  expect(await faceOf(header)).toEqual(FULL);
  expect(await faceOf(heading(page, "방랑하는고래"))).toEqual(FULL);
  expect(await faceOf(page.getByText("역할", { exact: true }))).toEqual(CONTENT);
  expect(await faceOf(heading(page, "최근 전투"))).toEqual(CONTENT);
  expect(await faceOf(battles(page).first())).toEqual(BATTLE);
  expect(await faceOf(button(page, "더 보기").locator(".."))).toEqual(CONTENT);
  expect(await faceOf(button(page, "모드별 승률"))).toEqual(CONTENT);
  await page.getByRole("tab", { name: "브롤러 14/109" }).click();
  expect(await faceOf(page.getByRole("link", { name: /^모티스, / }))).toEqual(CONTENT);

  await page.goto(clubPath(tags.clubOk));
  await expect(people(page).first()).toBeVisible();
  expect(await faceOf(heading(page, CLUB.name))).toEqual(FULL);
  expect(await faceOf(people(page).first())).toEqual(CONTENT);
  expect(await faceOf(button(page, "더 보기").locator(".."))).toEqual(CONTENT);
  expect(await faceOf(button(page, "클럽 소개"))).toEqual(CONTENT);
});

/** 이름을 바꿔 답할 때 대신 찾는 글. '은' 은 클럽에 든 플레이어가 앞에 오고 한 쪽(스물)이 찬다. */
const INSTEAD = { player: "은", club: "다" };
const FOUND_CLUBS = clubs.content.filter(({ name }) => name.includes(INSTEAD.club)).length;
/** 이름이 놓이는 화면. 주소는 찾을 글을 받는다. */
const NAMED = [
  { name: "플레이어의 머리와 전투", path: () => `${playerPath(tags.playerOk)}?`, ready: openBattles },
  {
    name: "클럽의 머리와 멤버",
    path: () => `${clubPath(tags.clubOk)}?`,
    ready: async (page: Page) => {
      await headDone(page);
      await expect(people(page)).toHaveCount(15);
    },
  },
  { name: "검색 결과", path: (q: string) => `/search?q=${encodeURIComponent(q)}&`, ready: (page: Page) => expect(people(page)).toHaveCount(20 + FOUND_CLUBS) },
] as const;
const FOREIGN = { 아랍어: "عبدالله", 태국어: "สมชาย", 이모지: "🔥🔥", "한 글자": "ㅋ" };

type Spot = { text: string; left: number; first: number | null; top: number; height: number };
/**
 * 보이는 글과 그림의 자리. 글은 글자가 차지한 왼쪽 끝이고, 이름이 아닌 글은 첫 글자의 자리도 낸다. 줄에서 글의 차례가 뒤집히면 첫 글자가 왼쪽 끝에 없다.
 * 브라우저 안에서 돈다. 바깥 이름을 쓰지 않는다.
 */
function spotsOf(root: Element, name: string): Spot[] {
  const line = document.createRange();
  return [...root.querySelectorAll("div[dir], h1, img, svg")].filter((el) => el.checkVisibility({ visibilityProperty: true })).map((el) => {
    const { left, top, height } = el.getBoundingClientRect();
    const text = el.textContent!;
    if (!el.matches("div, h1")) return { text: "그림", left, first: null, top, height };
    line.selectNodeContents(el);
    const start = line.getBoundingClientRect().left;
    if (text === name) return { text: "이름", left: start, first: null, top, height };
    const node = document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode()!;
    line.setStart(node, 0);
    line.setEnd(node, 1);
    return { text: text.replace(name, "이름"), left: start, first: line.getBoundingClientRect().left, top, height };
  });
}

for (const { name: place, path, ready } of NAMED) {
  test(`이름이 아랍어 · 태국어 · 이모지 · 한 글자여도 줄의 모양과 차례가 그대로다: ${place}`, async ({ page }) => {
    let shown = "";
    const rename = (value: unknown): unknown => {
      if (Array.isArray(value)) return value.map(rename);
      if (typeof value !== "object" || value === null) return value;
      const next: Record<string, any> = Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, rename(inner)]));
      if (!("tag" in next && "name" in next)) return next;
      // 랭크가 없으면 검색 결과의 태그와 클럽이 한 글이다. 픽스처에는 그런 플레이어가 없어 몇 명의 랭크를 뺀다
      const unranked = next.club && next.tag !== tags.playerOk && next.trophies % 2;
      return { ...next, name: shown, ...(unranked && { rankedRank: null }) };
    };
    await page.route("**/v1/**", async (route) => {
      const url = new URL(route.request().url());
      // 픽스처에는 없는 이름이라 늘 같은 것을 찾게 한다
      if (url.searchParams.has("q")) url.searchParams.set("q", url.pathname.includes("/club/") ? INSTEAD.club : INSTEAD.player);
      if (url.searchParams.has("name")) url.searchParams.set("name", INSTEAD.player);
      const response = await route.fetch({ url: url.href });
      await route.fulfill({ response, json: rename(await response.json()) });
    });
    for (const [width, scale] of [[412, 1], [360, 1.3]] as const) {
      await page.setViewportSize({ width, height: 2400 });
      const look = async (name: string) => {
        shown = name;
        // 이름의 앞 글자로 찾아 굵은 조각과 나머지로 나뉘게 한다
        await page.goto(`${path([...name][0]!)}font-scale=${scale}`);
        await ready(page);
        await page.evaluate(() => document.fonts.ready);
        await waitForImages(page);
        return scroller(page).evaluate(spotsOf, name);
      };
      const usual = await look("별빛고래");
      expect(usual.filter(({ text }) => text === "이름").length).toBeGreaterThan(10);
      for (const [script, name] of Object.entries(FOREIGN)) {
        const near = (value: number) => expect.closeTo(value, 0);
        const same = usual.map(({ text, left, first, top, height }) => ({ text, left: near(left), first: first === null ? null : near(first), top: near(top), height: near(height) }));
        expect.soft(await look(name), `${script} · 폭 ${width} · 글자 ${scale}배`).toEqual(same);
      }
    }
  });
}

test.describe("넓은 화면에서 보다가 폭 360 으로 접어도 고른 것이 남고 넘치지 않는다", () => {
  test.beforeEach(({ page }) => page.setViewportSize({ width: 800, height: 1280 }));
  /** 접는다. */
  const fold = async (page: Page) => {
    await page.setViewportSize({ width: 360, height: 780 });
    expect(await overflows(page)).toEqual([]);
    expect(await overlaps(page)).toEqual([]);
  };

  test("펼친 전투", async ({ page }) => {
    await page.goto(`${playerPath(tags.playerOk)}?font-scale=1.3`);
    await openBattles(page);
    await fold(page);
    for (const i of [0, 1, 5]) await expect(battles(page).nth(i).getByRole("button")).toHaveAttribute("aria-expanded", "true");
  });

  test("고른 탭과 적던 이름, 펼친 브롤러", async ({ page }) => {
    await page.goto(`${playerPath(tags.playerOk)}?font-scale=1.3`);
    const tab = page.getByRole("tab", { name: "브롤러 14/109" });
    await tab.click();
    const field = page.getByRole("searchbox", { name: "브롤러 이름 검색" });
    await field.fill("콜");
    await button(page, "콜트 더 보기").click();
    await fold(page);
    await expect(tab).toHaveAttribute("aria-selected", "true");
    await expect(field).toHaveValue("콜");
    await expect(button(page, "콜트 더 보기")).toHaveAttribute("aria-expanded", "true");
  });

  test("적던 검색어", async ({ page }) => {
    await page.goto("/search?font-scale=1.3");
    const field = page.getByRole("searchbox", { name: "통합 검색" });
    await field.fill("다");
    await expect(people(page).first()).toBeAttached();
    await fold(page);
    await expect(field).toHaveValue("다");
    await expect(field).toBeFocused();
  });

  test("모두 편 클럽의 정렬", async ({ page }) => {
    await page.goto(`${clubPath(tags.clubOk)}?font-scale=1.3`);
    await button(page, "더 보기").click();
    await button(page, "역할 정렬").click();
    await fold(page);
    await expect(people(page)).toHaveCount(CLUB.members.length);
    await expect(button(page, "역할 정렬, 내림차순")).toBeAttached();
  });

  test("이벤트의 구간과 정렬, 펼친 줄", async ({ page }) => {
    await page.goto("/events/15000007?font-scale=1.3");
    await pick(page, "티어 구간", "마스터+");
    await button(page, "승률 정렬").click();
    await button(page, "콜트 더 보기").click();
    await fold(page);
    await expect(page.getByRole("combobox", { name: "티어 구간, 마스터+" })).toBeVisible();
    await expect(button(page, "승률 정렬, 내림차순")).toBeAttached();
    await expect(button(page, "콜트 더 보기")).toHaveAttribute("aria-expanded", "true");
    // 없어진 픽률의 열은 펼친 줄에 있다
    await expect(page.getByTestId("row-detail")).toContainText(/^픽률/);
  });

  test("고른 랭킹의 탭과 국가", async ({ page }) => {
    await page.goto("/rankings?font-scale=1.3");
    await page.getByRole("tab", { name: "클럽", exact: true }).click();
    await pick(page, "국가", "한국");
    await expect(ranks(page).first()).toBeVisible();
    await expect(page.getByText("· 멤버 20/30").first()).toBeVisible();
    await fold(page);
    await expect(page.getByRole("tab", { name: "클럽", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByRole("combobox", { name: "국가, 한국" })).toBeVisible();
    // 태그가 들지 않아 멤버 수만 남는다
    await expect(page.getByText("멤버 20/30", { exact: true }).first()).toBeVisible();
  });
});

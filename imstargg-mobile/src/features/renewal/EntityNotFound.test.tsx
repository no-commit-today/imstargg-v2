import tags from "@fixtures/tags.json";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { Activity, Profiler, useLayoutEffect, useState, type ReactNode } from "react";
import { Keyboard, View } from "react-native";
import { queryKeys } from "@/domains/queryKeys";
import type { RenewalResponse, RenewalStatus } from "@/domains/renewal/dto";
import type { RenewalType } from "@/domains/renewal/model";
import { renewalQueries } from "@/domains/renewal/queries";
import { isListOpen, markListOpen, takeListOpen } from "@/features/renewal/listOpen";
import { toUrlPath } from "@/lib/tag";
import { ICONS } from "~/ds/icons";
import { Text } from "~/ds/Text";
import { clubProfile } from "~/queries/club";
import { playerProfile } from "~/queries/player";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { clubReplies, playerReplies } from "../../../tests/setup/replies";
import { EntityNotFound } from "./EntityNotFound";
import { useRenewalView } from "./useRenewalView";

const mockNavigate = jest.fn();
const mockDismissTo = jest.fn();
jest.mock("expo-router", () => {
  const router = { navigate: (href: string) => mockNavigate(href), dismissTo: (href: string) => mockDismissTo(href) };
  return { ...jest.requireActual("expo-router"), useRouter: () => router };
});

const TAGS = { player: tags.playerOk, club: tags.clubOk };
const TAG = TAGS.player;
const PATHS = { player: `/v1/players/${toUrlPath(TAGS.player)}`, club: `/v1/clubs/${toUrlPath(TAGS.club)}` };
const ASK = `GET ${PATHS.player}/renewal`;
const REQUEST = `POST ${PATHS.player}/renewal`;
const PROFILE = `GET ${PATHS.player}`;

const missing = () => new Response(null, { status: 404 });
const broken = () => Response.json({}, { status: 500 });

/** 서버에 태그마다 한 줄 있는 갱신 기록. 없으면 null 이다. */
let record: RenewalResponse | null;
/** 서버에 저장된 프로필이 있다. */
let saved: boolean;
const recordOf = (status: RenewalStatus, progressing: boolean, canRenew: boolean): RenewalResponse => {
  const now = new Date().toISOString();
  return { tag: TAG, status, progressing, canRenew, requestedAt: now, executedAt: null, renewedAt: progressing ? null : now };
};
const ended = (status: RenewalStatus) => recordOf(status, false, true);
const running = () => recordOf("REQUESTED", true, false);
const delayed = () => recordOf("REQUESTED", true, true);
/** 워커가 그 요청을 끝낸다. */
const finish = (status: RenewalStatus = "COMPLETED") => {
  record = ended(status);
  saved = status === "COMPLETED";
};
const read = () => (record ? Response.json(record) : missing());
const accept = () => Response.json((record = running()));

type Reply = () => Response | Promise<Response>;
/** 답을 문으로 막아 두고 연다. */
function gate(reply: Reply) {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { reply: () => opened.then(reply), open: () => act(async () => open()) };
}
/** 프로필 · 갱신을 읽는 답 · 요청의 답만 바꾼다. */
function serve({ get = read, post = accept, profile }: { get?: Reply; post?: Reply; profile?: Reply } = {}) {
  const profiles = { ...playerReplies(), ...clubReplies() };
  const api = mockApi(
    Object.fromEntries(
      Object.values(PATHS).flatMap((path) => [
        [`GET ${path}`, () => (saved ? (profile?.() ?? Response.json(profiles[path])) : missing())],
        [`GET ${path}/renewal`, get],
        [`POST ${path}/renewal`, post],
      ]),
    ),
  );
  return (line: string) => requestsOf(api).filter((request) => request === line).length;
}

const onRequest = jest.fn();
/** 그릴 때마다 보인 모습. */
let drawn: string[][];

/** 그려진 뒤 효과가 돌기 전에 할 일. */
let onDraw: (() => void) | null;
/** 불러온 상세의 머리가 그려질 때마다의 상태. */
let heads: string[];
function Head({ type }: { type: RenewalType }) {
  const { state } = useRenewalView(type, TAGS[type]);
  useLayoutEffect(() => void heads.push(state));
  return null;
}

/** 이 부품을 붙이는 화면. 프로필이 `null` 이고 갱신 상태를 받은 뒤에만 붙인다. */
function Entity({ type, head = false }: { type: RenewalType; head?: boolean }) {
  const tag = TAGS[type];
  const player = useQuery({ ...playerProfile(TAGS.player), enabled: type === "player" }).data;
  const club = useQuery({ ...clubProfile(TAGS.club), enabled: type === "club" }).data;
  const renewal = useQuery(renewalQueries.get(type, tag)).data;
  const profile = type === "player" ? player : club;
  if (profile) return head ? <Head type={type} /> : <Text type="body-compact">상세</Text>;
  if (profile === undefined || renewal === undefined) return null;
  return (
    <Profiler id="entity" onRender={() => { drawn.push(look()); onDraw?.(); }}>
      <EntityNotFound type={type} tag={tag} footer={<Text type="body-compact">태그 찾는 법</Text>} onRequest={onRequest} />
    </Profiler>
  );
}

let setPages: (change: (pages: ReactNode[]) => ReactNode[]) => void;
/** 앱의 화면 더미. 맨 위만 보이고, 가려진 것은 모습과 상태만 남는다. */
function Stack() {
  const [pages, set] = useState<ReactNode[]>([]);
  useLayoutEffect(() => void (setPages = set), []);
  return pages.map((page, i) => (
    <Activity key={i} mode={i === pages.length - 1 ? "visible" : "hidden"}>
      <View testID="page">{page}</View>
    </Activity>
  ));
}
const push = (page: ReactNode) => act(async () => setPages((pages) => [...pages, page]));
const back = () => act(async () => setPages((pages) => pages.slice(0, -1)));
/** 다른 화면이 위에 온다. 돌아올 때는 `back` 이다. */
const leave = () => push(null);

/** 시계를 100ms 씩 보낸다. 그사이에 온 답이 부른 것까지 그려진다. */
async function pass(ms: number) {
  for (let left = ms; left > 0; left -= 100) await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(100, left))));
}
/** 막 온 답이 그려질 만큼만 보낸다. */
const settle = () => pass(10);
const visit = async (type: RenewalType = "player") => {
  await push(<Entity type={type} />);
  await settle();
};
const open = async (type?: RenewalType) => {
  await renderScreen(<Stack />);
  await visit(type);
};

/** 맨 위의 화면. */
const page = () => screen.getAllByTestId("page", { includeHiddenElements: true }).at(-1)!;
/** 핀과, 위에서 아래로 그려진 글. */
const look = () => [
  ...page().queryAll(({ type }) => type.includes("ExpoImage")).map(({ props }) => props.recyclingKey.replace("/assets/", "")),
  ...page().queryAll(({ type }) => type === "Text").map(({ children }) => children.join("")),
];
const looks = (name: string, tag: string) => {
  const record = (pin: string, button: string, ...status: string[]) => [pin, tag, `${name} 기록이 아직 없어요`, button, "홈으로", ...status, "태그 찾는 법"];
  return {
    ready: record("otis_pin.png", "불러오기"),
    running: record("otis_pin.png", "불러오는 중…"),
    delayed: record("otis_pin.png", "다시 시도"),
    failed: record("leon_phew_pin.png", "다시 시도", "불러오지 못했어요"),
    missing: ["spike_facepalm_pin.png", `게임에 없는 ${name} 태그예요`, "다시 검색", "홈으로", "태그 찾는 법"],
  };
};
const PLAYER = looks("플레이어", TAGS.player);
const CLUB = looks("클럽", TAGS.club);
/** 저장돼 화면이 상세로 바뀌었다. */
const LOADED = ["상세"];
/** 이 부품이 보인 모습을 차례로. 이어서 같은 것은 하나로 센다. */
const shown = () => drawn.filter((one, i) => String(one) !== String(drawn[i - 1]));

const button = () => within(page()).getByRole("button");
const link = (name: string) => within(page()).getByRole("link", { name });
const heading = () => within(page()).getByRole("heading");
const icons = () => page().queryAll(({ type }) => type === "RNSVGPath").map(({ props }) => props.d);
const press = async (target = button()) => {
  await fireEvent.press(target);
  await settle();
};

beforeEach(() => {
  jest.useFakeTimers();
  [mockNavigate, mockDismissTo, onRequest].forEach((mock) => mock.mockClear());
  [record, saved, drawn, heads, onDraw] = [null, false, [], [], null];
});
afterEach(() => {
  takeListOpen("player", TAGS.player);
  takeListOpen("club", TAGS.club);
  jest.useRealTimers();
});

describe("누르기 전", () => {
  test("저장된 적 없으면 불러오기와 홈으로이고, 버튼은 태그까지 읽힌다", async () => {
    const count = serve();
    await open();
    expect(look()).toEqual(PLAYER.ready);
    expect(button()).toHaveAccessibleName(`${TAG} 플레이어 불러오기`);
    expect(button()).toBeEnabled();
    expect(icons()).toEqual([ICONS["refresh-cw"]]);
    await press(link("홈으로"));
    expect(mockDismissTo).toHaveBeenCalledWith("/");
    await pass(3000);
    expect(count(REQUEST)).toBe(0);
  });

  test("클럽은 클럽의 말과 주소다", async () => {
    const count = serve();
    await open("club");
    expect(look()).toEqual(CLUB.ready);
    expect(button()).toHaveAccessibleName(`${TAGS.club} 클럽 불러오기`);
    await press();
    expect(count(`POST ${PATHS.club}/renewal`)).toBe(1);
    expect(look()).toEqual(CLUB.running);
    finish("NOT_FOUND");
    await pass(600);
    expect(look()).toEqual(CLUB.missing);
    expect(within(page()).getByRole("searchbox", { name: "클럽 태그" })).toHaveProp("value", TAGS.club);
  });

  test.each<RenewalStatus>(["COMPLETED", "NOT_FOUND"])("처음부터 %s 로 끝나 있던 태그는 불러오기다", async (status) => {
    record = ended(status);
    const count = serve();
    await open();
    await pass(3000);
    expect(shown()).toEqual([PLAYER.ready]);
    expect(count(PROFILE)).toBe(1);
  });

  test("지연이면 다시 시도다", async () => {
    record = delayed();
    serve();
    await open();
    expect(look()).toEqual(PLAYER.delayed);
    expect(button()).toHaveAccessibleName("다시 시도");
    await press();
    expect(look()).toEqual(PLAYER.running);
  });

  test("갱신이 실패로 끝나 있던 태그는 '불러오지 못했어요' 와 다시 시도다", async () => {
    record = ended("FAILED");
    serve();
    await open();
    expect(shown()).toEqual([PLAYER.failed]);
    expect(button()).toHaveAccessibleName("다시 시도");
  });
});

describe("누른 뒤", () => {
  test("불러오기를 누르면 잠기고, 끝나도 프로필이 올 때까지 '불러오는 중…' 이며, 그 태그의 것을 한 번 다시 받는다", async () => {
    const profile = gate(() => Response.json(playerReplies()[PATHS.player]));
    const count = serve({ profile: profile.reply });
    await open();
    await press();
    expect(look()).toEqual(PLAYER.running);
    expect(button()).toBeDisabled();
    expect(button()).toBeBusy();
    expect(icons()).toEqual([ICONS["loader-circle"]]);
    finish();
    await pass(5000);
    expect(look()).toEqual(PLAYER.running);
    expect(count(PROFILE)).toBe(2);
    await profile.open();
    await settle();
    expect(look()).toEqual(LOADED);
    expect(shown()).toEqual([PLAYER.ready, PLAYER.running]);
    expect(count(REQUEST)).toBe(1);
    expect(count(PROFILE)).toBe(2);
  });

  test.each(["player", "club"] as const)("불러오면 그 태그로 찾아 둔 %s 의 0건도 낡고, 다른 글로 찾은 것은 그대로다", async (type) => {
    serve();
    let client!: QueryClient;
    const Probe = () => {
      const found = useQueryClient();
      useLayoutEffect(() => void (client = found), [found]);
      return null;
    };
    await renderScreen(<><Probe /><Stack /></>);
    const keys = ([[TAGS[type], 5], [TAGS[type], 20], ["콜트", 20]] as const).map(([text, limit]) => queryKeys[type].search(text, limit));
    for (const key of keys) client.setQueryData(key, { content: [], hasNext: false });
    const stale = () => keys.map((key) => client.getQueryState(key)?.isInvalidated);
    await visit(type);
    await press();
    expect(stale()).toEqual([false, false, false]);
    finish();
    await pass(5000);
    expect(look()).toEqual(LOADED);
    expect(stale()).toEqual([true, true, false]);
  });

  test("한 박자에 두 번 눌러도 요청은 한 번이다", async () => {
    const count = serve();
    await open();
    await act(async () => {
      await fireEvent.press(button());
      await fireEvent.press(button());
    });
    await settle();
    expect(count(REQUEST)).toBe(1);
    expect(onRequest).toHaveBeenCalledTimes(1);
    finish();
    await pass(600);
    expect(shown()).toEqual([PLAYER.ready, PLAYER.running]);
    expect(look()).toEqual(LOADED);
  });

  test("완료였던 태그도 다시 불러오면 끝까지 '불러오는 중…' 이다", async () => {
    record = ended("COMPLETED");
    serve();
    await open();
    await press();
    await pass(1000);
    finish();
    await pass(600);
    expect(shown()).toEqual([PLAYER.ready, PLAYER.running]);
    expect(look()).toEqual(LOADED);
  });

  test("진행을 본 뒤의 NOT_FOUND 만 게임에 없는 태그다", async () => {
    record = ended("NOT_FOUND");
    const count = serve();
    await open();
    expect(look()).toEqual(PLAYER.ready);
    await press();
    expect(look()).toEqual(PLAYER.running);
    finish("NOT_FOUND");
    await pass(600);
    expect(look()).toEqual(PLAYER.missing);
    expect(within(page()).queryByRole("button")).toBeNull();
    expect(count(PROFILE)).toBe(1);
  });

  // 옛 결과를 방금 누른 요청의 결과로 읽지 않는다
  test.each<RenewalStatus>(["NOT_FOUND", "COMPLETED"])("요청이 실패하면 옛 %s 가 있어도 '불러오지 못했어요' 와 다시 시도다", async (status) => {
    record = ended(status);
    const post = gate(broken);
    const count = serve({ post: post.reply });
    await open();
    await press();
    expect(look()).toEqual(PLAYER.running);
    await post.open();
    await pass(3000);
    expect(shown()).toEqual([PLAYER.ready, PLAYER.running, PLAYER.failed]);
    expect(button()).toBeEnabled();
    expect(count(PROFILE)).toBe(1);
  });

  test.each([
    ["COMPLETED", LOADED],
    ["NOT_FOUND", PLAYER.missing],
  ] as const)("지연이던 것이 %s 로 끝난 것도 새 결과다", async (status, end) => {
    record = delayed();
    serve();
    await open();
    finish(status);
    await pass(600);
    expect(look()).toEqual(end);
    expect(shown()).not.toContainEqual(PLAYER.ready);
  });

  test("지연이라 다시 요청하는 동안 앞의 것이 없는 태그로 끝나도 이번 요청을 기다린다", async () => {
    record = delayed();
    const post = gate(accept);
    serve({ post: post.reply });
    await open();
    await press();
    finish("NOT_FOUND");
    await pass(1000);
    expect(look()).toEqual(PLAYER.running);
    await post.open();
    finish();
    await pass(600);
    expect(shown()).toEqual([PLAYER.delayed, PLAYER.running]);
    expect(look()).toEqual(LOADED);
  });

  test("다시 시도를 눌러 이어서 불러온다", async () => {
    let post: Reply = broken;
    const count = serve({ post: () => post() });
    await open();
    await press();
    expect(look()).toEqual(PLAYER.failed);
    post = accept;
    await press();
    expect(look()).toEqual(PLAYER.running);
    finish("FAILED");
    await pass(600);
    expect(look()).toEqual(PLAYER.failed);
    await press();
    finish();
    await pass(600);
    expect(look()).toEqual(LOADED);
    expect(count(REQUEST)).toBe(3);
  });

  test("다른 곳의 갱신이 먼저 가 있어 거절되어도 그것이 끝나기를 기다린다", async () => {
    serve({
      post: () => {
        record = running();
        return Response.json({ message: "RENEWAL_ALREADY_IN_PROGRESS" }, { status: 409 });
      },
    });
    await open();
    await press();
    expect(look()).toEqual(PLAYER.running);
    finish();
    await pass(600);
    expect(look()).toEqual(LOADED);
  });

  // 요청의 실패는 5분 동안 남는다. 지우지 않으면 불러온 플레이어의 머리가 '갱신하지 못했어요' 다
  test.each<[string, Reply]>([
    ["다른 곳의 갱신이 먼저 가 있어 거절된", () => Response.json({ message: "RENEWAL_ALREADY_IN_PROGRESS" }, { status: 409 })],
    ["요청은 닿았는데 답을 잃은", () => Promise.reject(new TypeError("Network request failed"))],
  ])("%s 뒤에 불러와도 머리는 실패로 시작하지 않는다", async (_name, post) => {
    serve({
      post: () => {
        record = running();
        return post();
      },
    });
    await renderScreen(<Stack />);
    await push(<Entity type="player" head />);
    await settle();
    await press();
    await pass(600);
    finish();
    await pass(1_000);
    expect(heads.at(-1)).toBe("ready");
    expect(heads).not.toContain("failed");
  });

  test("지연에서 다시 누른 요청이 실패하면 '불러오지 못했어요' 다", async () => {
    record = delayed();
    serve({ post: broken });
    await open();
    await press();
    await settle();
    expect(look()).toEqual(PLAYER.failed);
  });

  test("누르면 `onRequest` 를 부르고, 목록에서 와 저절로 요청할 때는 부르지 않는다", async () => {
    markListOpen("player", TAG);
    const count = serve({ post: broken });
    await open();
    expect(count(REQUEST)).toBe(1);
    expect(look()).toEqual(PLAYER.failed);
    expect(onRequest).not.toHaveBeenCalled();
    await press();
    expect(onRequest).toHaveBeenCalledTimes(1);
    await press();
    expect(onRequest).toHaveBeenCalledTimes(2);
  });

  /** 다섯 모습을 차례로 지나며 그때마다 본다. */
  async function walk(check: (state: keyof typeof PLAYER) => void) {
    const at = (state: keyof typeof PLAYER) => {
      expect(look()).toEqual(PLAYER[state]);
      check(state);
    };
    serve();
    await open();
    at("ready");
    await press();
    at("running");
    record = delayed();
    await pass(600);
    at("delayed");
    finish("FAILED");
    await pass(600);
    at("failed");
    await press();
    finish("NOT_FOUND");
    await pass(600);
    at("missing");
  }

  test("모습이 바뀌어도 제목과 첫 버튼은 새로 붙지 않는다", async () => {
    let first: [title: unknown, load: unknown, home: unknown] | undefined;
    await walk((state) => {
      const load = within(page()).queryByRole("button");
      first ??= [heading(), load, link("홈으로")];
      expect(heading()).toBe(first[0]);
      // 바뀐 제목이 스스로 읽히는 길은 이것뿐이다
      expect(heading().parent).toHaveProp("aria-live", "polite");
      expect(load).toBe(state === "missing" ? null : first[1]);
      expect(link("홈으로")).toBe(first[2]);
    });
  });

  test("'태그 찾는 법' 은 어느 모습에나 맨 아래에 있다", async () => {
    await walk(() => expect(look().at(-1)).toBe("태그 찾는 법"));
  });
});

describe("목록에서 왔을 때", () => {
  beforeEach(() => markListOpen("player", TAG));

  test("첫 그림부터 '불러오는 중…' 이고 한 번만 요청한다", async () => {
    const count = serve();
    await open();
    expect(isListOpen("player", TAG)).toBe(false);
    finish();
    await pass(3000);
    expect(shown()).toEqual([PLAYER.running]);
    expect(look()).toEqual(LOADED);
    expect(count(REQUEST)).toBe(1);
  });

  test("클럽도 같다", async () => {
    markListOpen("club", TAGS.club);
    const count = serve();
    await open("club");
    finish();
    await pass(600);
    expect(shown()).toEqual([CLUB.running]);
    expect(count(`POST ${PATHS.club}/renewal`)).toBe(1);
  });

  test("요청이 나가기 전에 다른 줄을 눌러도 '불러오는 중…' 에 갇히지 않고 요청한다", async () => {
    const count = serve();
    onDraw = () => {
      onDraw = null;
      markListOpen("player", "#2PQ9L8YV");
    };
    await open();
    expect(count(REQUEST)).toBe(1);
    finish();
    await pass(1_000);
    expect(screen.getByText("상세")).toBeOnTheScreen();
  });

  test("다른 태그를 누른 표시면 요청하지 않는다", async () => {
    markListOpen("player", tags.clubOk);
    const count = serve();
    await open();
    await pass(1000);
    expect(shown()).toEqual([PLAYER.ready]);
    expect(count(REQUEST)).toBe(0);
    takeListOpen("player", tags.clubOk);
  });

  test("이미 진행 중이면 요청하지 않고 끝을 기다린다", async () => {
    record = running();
    const count = serve();
    await open();
    await pass(1000);
    finish();
    await pass(600);
    expect(shown()).toEqual([PLAYER.running]);
    expect(look()).toEqual(LOADED);
    expect(count(REQUEST)).toBe(0);
    expect(isListOpen("player", TAG)).toBe(false);
  });

  test("저절로 낸 요청이 실패하면 다시 시도에 머문다", async () => {
    const count = serve({ post: broken });
    await open();
    await pass(5000);
    expect(shown()).toEqual([PLAYER.running, PLAYER.failed]);
    expect(count(REQUEST)).toBe(1);
  });

  test("저절로 불러와 없으면 게임에 없는 태그다", async () => {
    serve();
    await open();
    finish("NOT_FOUND");
    await pass(600);
    expect(shown()).toEqual([PLAYER.running, PLAYER.missing]);
  });

  test.each([
    ["COMPLETED", ended],
    ["NOT_FOUND", ended],
    ["FAILED", ended],
    ["REQUESTED", delayed],
  ] as const)("앞이 %s 여도 그 버튼이 비치지 않고 다시 불러온다", async (status, before) => {
    record = before(status);
    const count = serve();
    await open();
    finish();
    await pass(600);
    expect(shown()).toEqual([PLAYER.running]);
    expect(count(REQUEST)).toBe(1);
  });

  test("앞의 요청이 실패한 태그를 목록에서 다시 열어도 '다시 시도' 가 한 번도 그려지지 않는다", async () => {
    let post: Reply = broken;
    const count = serve({ post: () => post() });
    await open();
    expect(look()).toEqual(PLAYER.failed);
    await back();
    post = accept;
    drawn = [];
    markListOpen("player", TAG);
    await visit();
    finish();
    await pass(600);
    expect(shown()).toEqual([PLAYER.running]);
    expect(look()).toEqual(LOADED);
    expect(count(REQUEST)).toBe(2);
  });

  test("앞에서 낸 요청이 아직 가 있으면 다시 열어도 또 요청하지 않는다", async () => {
    const post = gate(accept);
    const count = serve({ post: post.reply });
    await open();
    await back();
    markListOpen("player", TAG);
    await visit();
    await post.open();
    await settle();
    finish();
    await pass(600);
    expect(count(REQUEST)).toBe(1);
    expect(shown()).toEqual([PLAYER.running]);
    expect(look()).toEqual(LOADED);
  });

  test("앞에서 낸 요청이 가 있는 동안 다시 열었는데 그것이 실패하면 다시 시도다", async () => {
    const post = gate(broken);
    serve({ post: post.reply });
    await open();
    await back();
    markListOpen("player", TAG);
    await visit();
    await post.open();
    await settle();
    expect(shown()).toEqual([PLAYER.running, PLAYER.failed]);
  });
});

describe("앞 화면의 실패", () => {
  test("실패한 태그를 찾아서 다시 열면 '불러오지 못했어요' 와 다시 시도이고, 5분이 지나면 불러오기다", async () => {
    const count = serve({ post: broken });
    await open();
    await press();
    await back();
    drawn = [];
    await visit();
    expect(shown()).toEqual([PLAYER.failed]);
    expect(count(REQUEST)).toBe(1);
    await back();
    await pass(300_000);
    drawn = [];
    await visit();
    expect(shown()).toEqual([PLAYER.ready]);
  });

  test("앞 화면에서 실패했어도 지금 진행 중이면 기다리고, 없는 태그로 끝나면 없는 태그다", async () => {
    serve({ post: broken });
    await open();
    await press();
    await leave();
    record = running();
    drawn = [];
    await visit();
    // 받아 둔 상태가 먼저 보이고, 다시 받은 것이 이어진다
    expect(shown()).toEqual([PLAYER.failed, PLAYER.running]);
    finish("NOT_FOUND");
    await pass(600);
    expect(look()).toEqual(PLAYER.missing);
  });
});

describe("다른 화면에 갔다 올 때", () => {
  test("불러오는 중에 떠나면 묻지 않고, 그사이 끝났으면 돌아와 '불러오는 중…' 에서 상세가 된다", async () => {
    const count = serve();
    await open();
    await press();
    await leave();
    const asked = count(ASK);
    finish();
    await pass(20_000);
    expect(count(ASK)).toBe(asked);
    drawn = [];
    await back();
    await settle();
    expect(shown().filter((one) => String(one) !== String(PLAYER.running))).toEqual([]);
    expect(look()).toEqual(LOADED);
    expect(count(REQUEST)).toBe(1);
    expect(count(PROFILE)).toBe(2);
  });

  test("진행을 본 뒤 떠난 동안 없는 태그로 끝나면 돌아와서 게임에 없는 태그다", async () => {
    serve();
    await open();
    await press();
    await leave();
    finish("NOT_FOUND");
    await pass(20_000);
    // 화면이 넘어가는 동안 모습이 바뀌어 비치지 않는다
    drawn = [];
    await back();
    await settle();
    expect(shown().at(-1)).toEqual(PLAYER.missing);
    expect(shown()).not.toContainEqual(PLAYER.ready);

    // 없는 태그인 채로 또 떠났다 와도 그대로이고, 적던 글도 남는다
    await fireEvent.changeText(within(page()).getByRole("searchbox"), " #2p ");
    drawn = [];
    await leave();
    await pass(20_000);
    await back();
    await settle();
    expect(look()).toEqual(PLAYER.missing);
    expect(shown().filter((one) => String(one) !== String(PLAYER.missing))).toEqual([]);
    expect(within(page()).getByRole("searchbox")).toHaveProp("value", " #2p ");
  });

  test("요청의 답이 오기 전에 떠났다 와도 끝나면 상세가 된다", async () => {
    const post = gate(accept);
    const count = serve({ post: post.reply });
    await open();
    await press();
    await leave();
    await post.open();
    finish();
    await pass(20_000);
    drawn = [];
    await back();
    await settle();
    expect(shown().filter((one) => String(one) !== String(PLAYER.running))).toEqual([]);
    expect(look()).toEqual(LOADED);
    expect(count(REQUEST)).toBe(1);
  });

  test("목록에서 와 저절로 요청한 직후에 떠났다 와도 요청은 한 번이다", async () => {
    markListOpen("player", TAG);
    const post = gate(accept);
    const count = serve({ post: post.reply });
    await open();
    await leave();
    // 위의 화면이 이 태그를 목록에서 또 열었고, 그사이 저장돼 표시를 쓰지 않았다
    markListOpen("player", TAG);
    await post.open();
    await pass(1000);
    await back();
    await pass(1000);
    expect(count(REQUEST)).toBe(1);
    expect(shown()).toEqual([PLAYER.running]);
    finish();
    await pass(600);
    expect(look()).toEqual(LOADED);
  });

  test("저절로 낸 요청이 떠난 동안 실패하면 돌아와서 다시 시도이고, 또 요청하지 않는다", async () => {
    markListOpen("player", TAG);
    const post = gate(broken);
    const count = serve({ post: post.reply });
    await open();
    await leave();
    await post.open();
    await pass(1000);
    await back();
    await pass(1000);
    expect(look()).toEqual(PLAYER.failed);
    expect(count(REQUEST)).toBe(1);
  });
});

describe("게임에 없는 태그", () => {
  const field = () => screen.getByRole("searchbox");
  const written = (): string => field().props.value;

  test.each([
    ["player", "#ABC!", PLAYER.missing, "플레이어 태그"],
    ["club", "#PO0L", CLUB.missing, "클럽 태그"],
  ] as const)("%s 의 태그 꼴이 아닌 %s 는 묻지 않고, 그 글이 든 검색 칸이 있다", async (type, tag, texts, label) => {
    const api = mockApi({});
    markListOpen(type, tag);
    await renderScreen(<Stack />);
    await push(<EntityNotFound type={type} tag={tag} footer={<Text type="body-compact">태그 찾는 법</Text>} onRequest={onRequest} />);
    await pass(3000);
    expect(look()).toEqual(texts);
    expect(requestsOf(api)).toEqual([]);
    expect(onRequest).not.toHaveBeenCalled();
    expect(field()).toHaveAccessibleName(label);
    expect(field()).toHaveProp("placeholder", label);
    expect(written()).toBe(tag);
    expect(screen.queryByRole("button")).toBeNull();
    await press(link("홈으로"));
    expect(mockDismissTo).toHaveBeenCalledWith("/");
    takeListOpen(type, tag);
  });

  test("고쳐서 자판의 검색이나 다시 검색을 누르면 그 글로 검색한다", async () => {
    mockApi({});
    const dismiss = jest.spyOn(Keyboard, "dismiss");
    await renderScreen(<Stack />);
    await push(<EntityNotFound type="player" tag="#ABC!" />);
    await press(link("다시 검색"));
    expect(mockNavigate.mock.calls).toEqual([["/search?q=%23ABC!"]]);
    // 이 화면은 떠나도 살아 있어 키보드가 결과 위에 남는다
    expect(dismiss).toHaveBeenCalledTimes(1);

    // 받은 글을 고쳐 되돌리면 조합이 끊긴다. 다듬는 것은 보낼 때다
    for (const text of ["ㅋ", "코", "콜", "콜ㅌ", " 콜트 "]) {
      await fireEvent.changeText(field(), text);
      expect(written()).toBe(text);
    }
    await press(link("다시 검색"));
    expect(mockNavigate).toHaveBeenLastCalledWith(`/search?q=${encodeURIComponent("콜트")}`);
    await fireEvent(field(), "submitEditing", { nativeEvent: { text: "#2PQ9 " } });
    expect(mockNavigate).toHaveBeenLastCalledWith("/search?q=%232PQ9");
    expect(mockNavigate).toHaveBeenCalledTimes(3);
  });

  test("비우고 누르면 빈 검색 화면이다", async () => {
    mockApi({});
    await renderScreen(<Stack />);
    await push(<EntityNotFound type="player" tag="#ABC!" />);
    await fireEvent.changeText(field(), "  ");
    await press(link("다시 검색"));
    expect(mockNavigate).toHaveBeenCalledWith("/search");
  });
});

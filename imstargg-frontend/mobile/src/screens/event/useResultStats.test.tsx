import patches from "@fixtures/statistics/patches.json";
import { act } from "@testing-library/react-native";
import { useState } from "react";
import { formatPercentPoint } from "@/domains/statistics/compare";
import type { StatsFilter } from "@/domains/statistics/queries";
import { buildQuery } from "@/lib/http/client";
import { mockApi, requestsOf } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { resultEventReplies } from "../../../tests/setup/replies";
import { useResultStats } from "./useResultStats";

const EVENT = 15001330;
const PATCHES = patches.content;
const [LATEST, BEFORE] = PATCHES.map(({ patchDate }) => patchDate) as [string, string];
const [BASIC, PREVIOUS] = [LATEST, BEFORE].map((patchDate): StatsFilter => ({ tierRange: "TROPHY_1000_PLUS", patchDate })) as [StatsFilter, StatsFilter];
const eventOf = (filter: StatsFilter) => `/v1/statistics/brawler/result${buildQuery({ eventId: EVENT, ...filter })}`;
const overallOf = (filter: StatsFilter) => `/v1/statistics/brawler/result${buildQuery({ ...filter })}`;

/** 저마다의 조건에서 전투 수 · 첫 줄(선더 프로그)의 전체 대비 · 가장 많이 오른 셋. */
const FROM = {
  basic: "290962 +4.0%p 롤라+8.8%p 앰버+5.7%p 코스모+5.4%p",
  previous: "184207 +7.0%p 롤라+11.8%p 앰버+8.7%p 코스모+8.4%p",
};

type Asked = { filter: StatsFilter | null; list: typeof PATCHES };
type State = ReturnType<typeof useResultStats> & { ask: (next: Asked) => void };
/** 그릴 때마다의 상태. */
const drawn: State[] = [];
beforeEach(() => void drawn.splice(0));
const last = () => drawn.at(-1)!;
const textOf = ({ shown }: State) =>
  shown && [shown.battles, formatPercentPoint(shown.rows[0]!.diff!), ...shown.best.map(({ brawler, diff }) => brawler.name + formatPercentPoint(diff!))].join(" ");
/** 지금까지 그려진 서로 다른 모습. 한 번이라도 비친 것까지 든다. */
const looks = () => [...new Set(drawn.map(textOf))];

function Probe({ initial }: { initial: StatsFilter | null }) {
  const [{ filter, list }, ask] = useState<Asked>({ filter: initial, list: PATCHES });
  drawn.push({ ...useResultStats(EVENT, filter, list), ask });
  return null;
}
const flush = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
let api: ReturnType<typeof mockApi>;
async function open(change: Record<string, object> = {}, initial: StatsFilter | null = BASIC) {
  api = mockApi({ ...resultEventReplies(EVENT), ...change });
  await renderScreen(<Probe initial={initial} />);
  await flush();
}
async function show(filter: StatsFilter | null, list = PATCHES) {
  await act(async () => last().ask({ filter, list }));
  await flush();
}
/** 답을 문으로 막아 둔다. */
function held(path: string) {
  let release!: () => void;
  const opened = new Promise<void>((resolve) => (release = resolve));
  return {
    reply: () => opened.then(() => Response.json(resultEventReplies(EVENT)[path])),
    open: async () => {
      await act(async () => release());
      await flush();
    },
  };
}

test.each([
  ["이 이벤트의 통계", eventOf(PREVIOUS), overallOf(PREVIOUS)],
  ["모든 이벤트의 통계", overallOf(PREVIOUS), eventOf(PREVIOUS)],
])("두 통계가 따로 와도 늘 같은 구간끼리 뺀다: %s 가 먼저 온다", async (_which, first, second) => {
  const [early, late] = [held(first), held(second)];
  await open({ [first]: early.reply, [second]: late.reply });
  expect(looks()).toEqual([null, FROM.basic]);
  await show(PREVIOUS);
  await early.open();
  expect([looks(), last().busy, last().shown?.filter]).toEqual([[null, FROM.basic], true, BASIC]);
  await late.open();
  expect([looks(), last().busy, last().shown?.filter]).toEqual([[null, FROM.basic, FROM.previous], false, PREVIOUS]);
});

test("보이는 조건의 패치가 목록에서 사라지면 시각만 모른다", async () => {
  await open();
  expect(last().shown?.lastBattleAt).toBe(PATCHES[0]!.lastBattleAt);
  await show(BASIC, PATCHES.slice(1));
  expect([textOf(last()), last().shown?.lastBattleAt]).toEqual([FROM.basic, null]);
});

test("조건이 없으면 묻지 않고, 보이던 것도 두지 않는다", async () => {
  await open({}, null);
  expect([requestsOf(api), last().shown, last().busy]).toEqual([[], null, false]);
  await show(BASIC);
  expect(textOf(last())).toBe(FROM.basic);
  await show(null);
  expect([last().shown, last().busy]).toEqual([null, false]);
});

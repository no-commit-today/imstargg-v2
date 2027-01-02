import patches from "@fixtures/statistics/patches.json";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { mockApi } from "../../../tests/setup/api";
import { renderScreen } from "../../../tests/setup/render";
import { useStatsFilterState, type InitialFilter } from "./useStatsFilterState";

const PATCHES = "/v1/statistics/patches";
const [LATEST, PREVIOUS] = patches.content.map(({ patchDate }) => patchDate) as [string, string];
const BASIC: InitialFilter = { tierRange: "TROPHY_1000_PLUS", patchDate: null };

/** 그릴 때마다 그 상태를 적는다. */
const drawn = jest.fn<void, [state: ReturnType<typeof useStatsFilterState>]>();
const last = () => drawn.mock.lastCall![0];
function Probe({ initial }: { initial: InitialFilter }) {
  const state = useStatsFilterState(initial);
  drawn(state);
  return state.bar;
}
const flush = () => act(async () => void (await new Promise((resolve) => setTimeout(resolve, 0))));
async function open(reply: object, initial: InitialFilter = BASIC) {
  mockApi({ [PATCHES]: reply });
  await renderScreen(<Probe initial={initial} />);
  await flush();
}
const picked = (): string[] => screen.queryAllByRole("combobox").map(({ props }) => props.accessibilityLabel);
async function choose(label: string, option: string) {
  await fireEvent.press(screen.getByRole("combobox", { name: new RegExp(`^${label}, `) }));
  await fireEvent.press(within(screen.getByTestId("float")).getByRole("radio", { name: option }));
}

test("고르지 않으면 기본 구간과 최신 패치이고, 고르면 그 조건이다", async () => {
  await open(patches);
  expect(last().patches).toEqual(patches.content);
  expect(last().filter).toEqual({ tierRange: "TROPHY_1000_PLUS", patchDate: LATEST });
  await choose("티어 구간", "신화+");
  await choose("패치", "11월 3일 패치");
  expect(last().filter).toEqual({ tierRange: "RANKED_MYTHIC_PLUS", patchDate: PREVIOUS });
});

test("초기화는 처음 조건이 아니라 기본 조건으로 간다", async () => {
  await open(patches, { tierRange: "RANKED_MASTERS_PLUS", patchDate: PREVIOUS });
  expect(last().filter).toEqual({ tierRange: "RANKED_MASTERS_PLUS", patchDate: PREVIOUS });
  await act(async () => last().reset());
  expect(last().filter).toEqual({ tierRange: "TROPHY_1000_PLUS", patchDate: LATEST });
  expect(picked()).toEqual(["티어 구간, 트로피 1,000+", "패치, 11월 11일 패치"]);
});

test("조건이 없는 까닭 셋을 가른다: 아직 모르는 것 · 패치가 없는 것 · 받지 못한 것", async () => {
  const reasons = () => {
    const { filter, preparing, blocked, bar } = last();
    return { filter, preparing, blocked: blocked !== null, bar: bar !== null };
  };
  await open(() => new Promise<Response>(() => undefined));
  expect(reasons()).toEqual({ filter: null, preparing: false, blocked: false, bar: true });
  // 받는 중에 연결이 끊겼다
  await act(async () => onlineManager.setOnline(false));
  expect(reasons()).toEqual({ filter: null, preparing: false, blocked: true, bar: true });
  await act(async () => onlineManager.setOnline(true));
  await screen.unmount();

  await open({ content: [] });
  expect(reasons()).toEqual({ filter: null, preparing: true, blocked: false, bar: false });
});

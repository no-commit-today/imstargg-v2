import { act, render, screen } from "@testing-library/react-native";
import { Activity } from "react";
import { Text } from "react-native";
import { useNow } from "./useNow";

const START = Date.parse("2026-12-29T09:00:00Z");
const MINUTE = 60_000;

beforeEach(() => void jest.useFakeTimers({ now: START }));
afterEach(() => void jest.useRealTimers());

/** 그릴 때마다 그 이름과 시각을 적는다. */
const drawn = jest.fn<void, [name: string, at: number]>();
const drawnOf = (name: string) => new Set(drawn.mock.calls.filter(([of]) => of === name).map(([, at]) => at));
function Clock({ name }: { name: string }) {
  const at = useNow() - START;
  drawn(name, at);
  return <Text>{`${name} ${at}`}</Text>;
}
const clock = <Clock name="갱신" />;
/** 앱의 화면처럼 가려져도 모습이 남고, 다시 보일 때 안의 것을 새로 그리지 않는다. */
const Screen = ({ shown }: { shown: boolean }) => <Activity mode={shown ? "visible" : "hidden"}>{clock}</Activity>;
const pass = (ms: number) => act(async () => void jest.advanceTimersByTime(ms));
const texts = () => screen.getAllByText(/\d$/).map(({ children }) => children.join(""));

test("여럿이 시계 하나를 보고 30초마다 함께 바뀐다", async () => {
  const start = jest.spyOn(globalThis, "setInterval");
  const view = await render(<Clock name="이벤트" />);
  await pass(10_000);
  await view.rerender(<><Clock name="이벤트" /><Clock name="갱신" /></>);
  await pass(19_999);
  expect(texts()).toEqual(["이벤트 0", "갱신 0"]);
  await pass(1);
  expect(texts()).toEqual(["이벤트 30000", "갱신 30000"]);
  expect(start).toHaveBeenCalledTimes(1);
});

test("모두 사라지면 시계가 멈추고, 다시 보이면 지금 시각이다", async () => {
  const [start, stop] = [jest.spyOn(globalThis, "setInterval"), jest.spyOn(globalThis, "clearInterval")];
  const view = await render(<Screen shown />);
  expect(stop).not.toHaveBeenCalled();
  await view.rerender(<Screen shown={false} />);
  expect(stop).toHaveBeenCalledWith(start.mock.results[0]!.value);
  await pass(10 * MINUTE);
  await view.rerender(<Screen shown />);
  expect(texts()).toEqual([`갱신 ${10 * MINUTE}`]);
});

test("모두 닫고 새로 연 화면은 첫 그림부터 지금 시각이다", async () => {
  const view = await render(<Clock name="갱신" />);
  await view.rerender(<></>);
  await pass(10_000);
  drawn.mockClear();
  await view.rerender(<Clock name="갱신" />);
  expect(drawnOf("갱신")).toEqual(new Set([10_000]));
});

// 상세로 바로 열면 아래의 홈은 가려진 채 그려진다
test("가려진 채 처음 그려진 화면도 보이면 지금 시각이다", async () => {
  const view = await render(<Screen shown={false} />);
  await pass(10 * MINUTE);
  await view.rerender(<Screen shown />);
  expect(texts()).toEqual([`갱신 ${10 * MINUTE}`]);
});

test("가려진 채 그려진 화면이 읽어 둔 시각으로 다음 화면의 첫 그림을 그리지 않는다", async () => {
  const view = await render(<Screen shown={false} />);
  await pass(10 * MINUTE);
  await view.rerender(<><Screen shown={false} /><Clock name="이벤트" /></>);
  expect(drawnOf("이벤트")).toEqual(new Set([10 * MINUTE]));
});

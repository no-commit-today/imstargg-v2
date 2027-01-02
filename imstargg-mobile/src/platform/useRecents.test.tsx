import { act, render, screen } from "@testing-library/react-native";
import { Activity } from "react";
import { Text } from "react-native";
import type { RecentEntry } from "@/lib/recentEntry";
import { addRecent, clearRecents, deleteRecent } from "./recents";
import { useRecents } from "./useRecents";

const PLAYER = { type: "player", key: "#2PQ9L8YV", name: "가", imageUrl: null, sub: "#2PQ9L8YV" } as const;
const CLUB = { type: "club", key: "#8QJ2", name: "모임", imageUrl: null, sub: "#8QJ2" } as const;

/** 그릴 때마다 받은 배열을 적는다. */
const drawn = jest.fn<void, [entries: readonly RecentEntry[]]>();
function Names() {
  const entries = useRecents();
  drawn(entries);
  return <Text>{entries.map(({ name }) => name).join(" ") || "없음"}</Text>;
}
const names = <Names />;
/** 앱의 화면처럼 가려져도 모습이 남는다. */
const Screen = ({ shown }: { shown: boolean }) => <Activity mode={shown ? "visible" : "hidden"}>{names}</Activity>;

beforeEach(() => clearRecents());

test("더하거나 지우면 보고 있는 화면이 바뀐다", async () => {
  await render(<Names />);
  expect(screen.getByText("없음")).toBeOnTheScreen();
  await act(async () => addRecent(PLAYER));
  await act(async () => addRecent(CLUB));
  expect(screen.getByText("모임 가")).toBeOnTheScreen();
  await act(async () => deleteRecent("club", CLUB.key));
  expect(screen.getByText("가")).toBeOnTheScreen();
  await act(async () => clearRecents());
  expect(screen.getByText("없음")).toBeOnTheScreen();
});

test("바뀌지 않았으면 같은 배열을 준다", async () => {
  addRecent(PLAYER);
  const view = await render(<Names />);
  await view.rerender(<Names />);
  const [first, second] = drawn.mock.calls.map(([entries]) => entries);
  expect(second).toBe(first);
});

test("화면을 떠나면 더 듣지 않는다", async () => {
  const view = await render(<Screen shown />);
  await view.rerender(<Screen shown={false} />);
  drawn.mockClear();
  await act(async () => addRecent(PLAYER));
  expect(drawn).not.toHaveBeenCalled();
  await view.rerender(<Screen shown />);
  expect(screen.getByText("가")).toBeOnTheScreen();
});

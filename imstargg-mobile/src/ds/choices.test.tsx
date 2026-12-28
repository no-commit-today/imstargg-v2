import { act, fireEvent, render, screen, userEvent } from "@testing-library/react-native";
import { FilterChips, SegmentedControl } from "./choices";
import { colors, motion, surfaceColors } from "./tokens";

const OPTIONS = [
  { value: "trophy", label: "트로피전" },
  { value: "ranked", label: "경쟁전" },
] as const;
const hold = (chip: Parameters<typeof fireEvent>[0]) => fireEvent(chip, "responderGrant", { persist: () => undefined, nativeEvent: {} });

describe.each([
  ["SegmentedControl", SegmentedControl],
  ["FilterChips", FilterChips],
])("%s", (_name, Choices) => {
  test("묶음의 이름 아래에서 고른 칸이 읽힌다", async () => {
    await render(<Choices label="전투 유형" value="trophy" options={OPTIONS} onValueChange={jest.fn()} />);
    expect(screen.getByLabelText("전투 유형")).toHaveProp("role", "radiogroup");
    expect(screen.getByRole("radio", { name: "트로피전" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "경쟁전" })).not.toBeChecked();
    expect(screen.getByText("트로피전")).toHaveStyle({ color: colors["on-ink"] });
    expect(screen.getByText("경쟁전")).toHaveStyle({ color: colors["ink-2"] });
  });

  // 안드로이드는 이것이 없으면 묶음의 View 를 만들지 않거나, 만들어도 고르는 칸을 그 안에 넣지 않는다
  test("묶음은 늘 만들어진다", async () => {
    await render(<Choices label="전투 유형" value="trophy" options={OPTIONS} onValueChange={jest.fn()} />);
    expect(screen.getByLabelText("전투 유형")).toHaveProp("collapsable", false);
  });

  test("다른 칸을 누르면 그 값을 부르고, 고른 칸을 다시 누르면 부르지 않는다", async () => {
    const onValueChange = jest.fn();
    await render(<Choices label="전투 유형" value="trophy" options={OPTIONS} onValueChange={onValueChange} />);
    await userEvent.press(screen.getByRole("radio", { name: "트로피전" }));
    expect(onValueChange).not.toHaveBeenCalled();
    await userEvent.press(screen.getByRole("radio", { name: "경쟁전" }));
    expect(onValueChange).toHaveBeenCalledTimes(1);
    expect(onValueChange).toHaveBeenCalledWith("ranked");
  });

  test("누르는 동안 바탕과 글자가 진해지고, 고른 칸은 그대로다", async () => {
    await render(<Choices label="전투 유형" value="trophy" options={OPTIONS} onValueChange={jest.fn()} />);
    for (const chip of screen.getAllByRole("radio")) await hold(chip);
    expect(screen.getByText("경쟁전")).toHaveStyle({ color: colors.ink });
    expect(screen.getByText("경쟁전").parent).toHaveStyle({ backgroundColor: colors["fill-hover"] });
    expect(screen.getByText("트로피전")).toHaveStyle({ color: colors["on-ink"] });
    expect(screen.getByText("트로피전").parent).toHaveStyle({ backgroundColor: colors.ink });
  });

  test("누르고 있으면 보이는 면이 0.97 로 줄어든다", async () => {
    jest.useFakeTimers();
    await render(<Choices label="전투 유형" value="trophy" options={OPTIONS} onValueChange={jest.fn()} />);
    await hold(screen.getByRole("radio", { name: "경쟁전" }));
    await act(async () => jest.advanceTimersByTime(motion.press));
    expect(screen.getByText("경쟁전").parent!.props.jestAnimatedStyle.value.transform).toEqual([{ scale: 0.97 }]);
    jest.useRealTimers();
  });
});

test("칩은 아무것도 고르지 않은 채로 둘 수 있다", async () => {
  await render(<FilterChips label="의견의 종류" value="" options={OPTIONS} onValueChange={jest.fn()} />);
  for (const chip of screen.getAllByRole("radio")) expect(chip).not.toBeChecked();
  expect(screen.getByText("경쟁전").parent).toHaveStyle({ backgroundColor: surfaceColors.canvas["control-bg"] });
});

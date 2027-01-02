import { render, screen } from "@testing-library/react-native";
import { TierBadge } from "./TierBadge";
import { tierColors } from "./tokens";

test("없는 티어는 그리지 않는다", async () => {
  await render(<TierBadge tier={null} />);
  expect(screen.toJSON()).toBeNull();
  await screen.rerender(<TierBadge tier={undefined} />);
  expect(screen.toJSON()).toBeNull();
});

test("티어 S 로 읽힌다", async () => {
  await render(<TierBadge tier="S" />);
  expect(screen.getByRole("img", { name: "티어 S" })).toHaveStyle({ width: 24, height: 24 });
  expect(screen.getByText("S")).toHaveStyle({ color: tierColors.S.ink });
});

test("순위는 1 · 2 · 3 을 S · A · B 의 색으로 보이고 1위로 읽힌다", async () => {
  await render(<TierBadge rank={1} />);
  expect(screen.getByRole("img", { name: "1위" })).toHaveStyle({ width: 26, height: 26 });
  expect(screen.getByText("1")).toHaveStyle({ color: tierColors.S.ink });
  await screen.rerender(<TierBadge rank={2} />);
  expect(screen.getByText("2")).toHaveStyle({ color: tierColors.A.ink });
  await screen.rerender(<TierBadge rank={3} />);
  expect(screen.getByText("3")).toHaveStyle({ color: tierColors.B.ink });
});

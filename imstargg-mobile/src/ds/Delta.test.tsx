import { render, screen } from "@testing-library/react-native";
import { Delta } from "./Delta";
import { colors } from "./tokens";

test("빼기 글자는 U+2212 이고, 오름과 내림은 부호와 색이 함께 바뀐다", async () => {
  await render(<Delta value={-1500} />);
  expect(screen.getByText("\u22121,500")).toHaveStyle({ color: colors.down });
  await screen.rerender(<Delta value={8} />);
  expect(screen.getByText("+8")).toHaveStyle({ color: colors.up });
});

test("0 은 `0`, null 은 그리지 않는다", async () => {
  await render(<Delta value={0} />);
  expect(screen.getByText("0")).toHaveStyle({ color: colors["ink-3"] });
  await screen.rerender(<Delta value={null} />);
  expect(screen.toJSON()).toBeNull();
});

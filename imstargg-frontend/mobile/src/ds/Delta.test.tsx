import { render, screen } from "@testing-library/react-native";
import { Delta } from "./Delta";
import { colors, textStyles } from "./tokens";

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

test("요약의 제목 줄에서는 `label` 글자다", async () => {
  const look = ({ fontSize, lineHeight, fontWeight }: (typeof textStyles)[keyof typeof textStyles]) => ({ fontSize, lineHeight, fontWeight, color: colors.up });
  await render(<Delta value={84} type="label" />);
  expect(screen.getByText("+84")).toHaveStyle(look(textStyles.label));
  await screen.rerender(<Delta value={84} />);
  expect(screen.getByText("+84")).toHaveStyle(look(textStyles["data-strong"]));
});

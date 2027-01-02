import { render, screen } from "@testing-library/react-native";
import { View } from "react-native";
import { Text } from "~/ds/Text";
import { colors } from "~/ds/tokens";
import { NameCell, NoValue, NumberCell } from "./cells";

test("이름은 굵게, 작은 줄은 흐리게 한 줄씩 쓰고 넘치면 끝을 줄인다", async () => {
  await render(<NameCell name="Moonlight" sub="별빛 클럽" />);
  expect(screen.getByText("Moonlight")).toHaveStyle({ fontSize: 14, fontWeight: 600, color: colors.ink });
  expect(screen.getByText("별빛 클럽")).toHaveStyle({ fontSize: 13, color: colors["ink-3"] });
  for (const text of ["Moonlight", "별빛 클럽"]) expect(screen.getByText(text)).toHaveProp("numberOfLines", 1);
  // 얼굴이 아니라 글자가 줄어든다
  expect(screen.getByText("Moonlight").parent).toHaveStyle({ flex: 1, minWidth: 0 });
});

test("글이 아닌 이름과 작은 줄은 그대로 놓는다", async () => {
  await render(<NameCell leading={<View testID="face" />} name={<Text type="mark">콜트</Text>} sub={<View testID="role" />} />);
  expect(screen.getByTestId("face")).toBeOnTheScreen();
  expect(screen.getByTestId("role").parent).toBe(screen.getByText("콜트").parent);
  expect(screen.getByText("콜트")).toHaveStyle({ fontWeight: 700 });
});

test("견주는 숫자만 굵고, 숫자는 두 줄이 되지 않는다", async () => {
  await render(<><NumberCell strong>55.8%</NumberCell><NumberCell>9.4%</NumberCell></>);
  expect(screen.getByText("55.8%")).toHaveStyle({ fontWeight: 800 });
  expect(screen.getByText("9.4%")).toHaveStyle({ fontWeight: 400 });
  for (const text of ["55.8%", "9.4%"]) expect(screen.getByText(text)).toHaveProp("numberOfLines", 1);
});

test("없는 값은 '기록 없음' 으로 읽힌다", async () => {
  await render(<NoValue />);
  expect(screen.getByLabelText("기록 없음")).toHaveTextContent("–");
});

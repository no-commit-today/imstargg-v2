import { isHiddenFromAccessibility, render, screen } from "@testing-library/react-native";
import { Icon, type IconName } from "./Icon";
import { ICONS } from "./icons";
import { colors } from "./tokens";

const drawn = (type: string) => screen.container.queryAll((node) => node.type === type);

test.each(Object.keys(ICONS) as IconName[])("이름마다 path 를 그리고 읽히지 않는다: %s", async (name) => {
  await render(<Icon name={name} color={colors["ink-2"]} />);
  expect(drawn("RNSVGPath").map((path) => path.props.d)).toEqual([ICONS[name]]);
  expect(isHiddenFromAccessibility(drawn("RNSVGSvgView")[0]!)).toBe(true);
});

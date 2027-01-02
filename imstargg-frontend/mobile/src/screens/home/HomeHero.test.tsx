import { fireEvent, screen } from "@testing-library/react-native";
import { renderScreen } from "../../../tests/setup/render";
import { HomeHero } from "./HomeHero";

const mockNavigate = jest.fn();
jest.mock("expo-router", () => {
  const router = { navigate: (href: string) => mockNavigate(href) };
  return { ...jest.requireActual("expo-router"), useRouter: () => router };
});

test("검색 칸은 적는 칸이 아니라 링크이고, 칸과 검색 버튼 모두 검색 화면으로 간다", async () => {
  await renderScreen(<HomeHero />);
  expect(screen.queryByRole("searchbox")).toBeNull();
  expect(screen.container.queryAll(({ type }) => type === "TextInput")).toEqual([]);
  expect(screen.getByText("#태그 또는 이름")).toBeOnTheScreen();
  for (const name of ["통합 검색", "검색"]) {
    mockNavigate.mockClear();
    await fireEvent.press(screen.getByRole("link", { name }));
    expect(mockNavigate.mock.calls).toEqual([["/search"]]);
  }
});

test("로고와 제목만 읽히고 그림 둘은 읽히지 않는다", async () => {
  await renderScreen(<HomeHero />);
  expect(screen.getByRole("heading")).toHaveTextContent("브롤스타즈 전적 · 브롤러 통계");
  const pictures = screen.container.queryAll(({ type }) => String(type).includes("ExpoImage"));
  expect(pictures.map(({ props }) => [props.recyclingKey, props.accessible, props.accessibilityLabel])).toEqual([
    ["/assets/shelly_default.webp", false, undefined],
    ["/assets/spike_default.webp", false, undefined],
    ["/assets/logo.svg", true, "ImStarGG"],
  ]);
});

test("태그 찾는 법은 플레이어 태그부터 연다", async () => {
  await renderScreen(<HomeHero />);
  await fireEvent.press(screen.getByRole("button", { name: "태그 찾는 법" }));
  expect(screen.getByRole("radio", { name: "플레이어 태그" })).toBeChecked();
});

import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { AccessibilityInfo } from "react-native";
import { renderScreen } from "../../../tests/setup/render";
import { TagGuideButton } from "./TagGuideButton";

const press = (role: "button" | "radio", name: string) => fireEvent.press(screen.getByRole(role, { name }));
const open = () => press("button", "태그 찾는 법");
const captions = () => screen.queryAllByText(/요$/).map(({ children }) => children.join(""));

const PLAYER_CAPTIONS = ["로비 왼쪽 위 프로필을 눌러요", "프로필 사진 아래가 플레이어 태그예요"];
const CLUB_CAPTIONS = ["로비 오른쪽 클럽을 눌러요", "오른쪽 위 인원수를 눌러요", "클럽 태그를 확인해요"];

test("버튼을 누르면 창이 열리고 플레이어 태그의 두 단계부터 보인다", async () => {
  await renderScreen(<TagGuideButton />);
  expect(screen.queryByTestId("dialog")).toBeNull();
  await open();
  expect(screen.getByRole("heading", { name: "태그 찾는 법" })).toBeOnTheScreen();
  expect(screen.getByLabelText("태그 종류")).toHaveProp("role", "radiogroup");
  expect(screen.getByRole("radio", { name: "플레이어 태그" })).toBeChecked();
  expect(captions()).toEqual(PLAYER_CAPTIONS);
});

test("클럽 태그로 바꾸면 세 단계다", async () => {
  await renderScreen(<TagGuideButton />);
  await open();
  await press("radio", "클럽 태그");
  expect(screen.getByRole("radio", { name: "클럽 태그" })).toBeChecked();
  expect(captions()).toEqual(CLUB_CAPTIONS);
});

test("`initialType` 이 club 이면 클럽 태그부터 연다", async () => {
  await renderScreen(<TagGuideButton initialType="club" />);
  await open();
  expect(screen.getByRole("radio", { name: "클럽 태그" })).toBeChecked();
  expect(captions()).toEqual(CLUB_CAPTIONS);
});

test("닫았다 다시 열면 처음 쪽부터다", async () => {
  await renderScreen(<TagGuideButton />);
  await open();
  await press("radio", "클럽 태그");
  await press("button", "닫기");
  expect(screen.queryByTestId("dialog")).toBeNull();
  await open();
  expect(captions()).toEqual(PLAYER_CAPTIONS);
});

test("그림은 저마다의 이름으로 읽히고 번호는 읽히지 않는다", async () => {
  const pictures = () => screen.getAllByRole("img").map(({ props }) => [props.recyclingKey, props.accessibilityLabel]);
  const numbers = (options?: { includeHiddenElements: boolean }) => screen.queryAllByText(/^\d$/, options).map(({ children }) => children.join(""));
  await renderScreen(<TagGuideButton />);
  await open();
  expect(pictures()).toEqual([
    ["/assets/tag-guide-player-1.webp", "브롤스타즈 로비 왼쪽 위의 프로필 버튼"],
    ["/assets/tag-guide-player-2.webp", "프로필 화면의 프로필 사진 아래에 있는 플레이어 태그"],
  ]);
  expect(numbers()).toEqual([]);
  expect(numbers({ includeHiddenElements: true })).toEqual(["1", "2"]);
  await press("radio", "클럽 태그");
  expect(pictures()).toEqual([
    ["/assets/tag-guide-club-1.webp", "브롤스타즈 로비 오른쪽의 클럽 버튼"],
    ["/assets/tag-guide-club-2.webp", "클럽 채팅 화면 오른쪽 위의 인원수 버튼"],
    ["/assets/tag-guide-club-3.webp", "클럽 정보 화면의 클럽 태그"],
  ]);
  expect(numbers()).toEqual([]);
  expect(numbers({ includeHiddenElements: true })).toEqual(["1", "2", "3"]);
});

test("닫으면 읽기 초점이 버튼으로 돌아간다", async () => {
  const focus = jest.mocked(AccessibilityInfo.sendAccessibilityEvent);
  const focused = () => (focus.mock.lastCall?.[0] as unknown as { props: { accessibilityLabel?: string } } | undefined)?.props.accessibilityLabel;
  await renderScreen(<TagGuideButton />);
  await open();
  await waitFor(() => expect(focus).toHaveBeenCalledTimes(1));
  await press("button", "닫기");
  await waitFor(() => expect(focus).toHaveBeenCalledTimes(2));
  expect(focused()).toBe("태그 찾는 법");
});

import { fireEvent, screen } from "@testing-library/react-native";
import { Linking } from "react-native";
import { colors } from "~/ds/tokens";
import { renderScreen } from "../../../tests/setup/render";
import appJson from "../../../app.json";
import { UpdateScreen } from "./UpdateScreen";

beforeEach(() => void jest.mocked(Linking.openURL).mockResolvedValue(undefined));

test("스토어의 주소는 `app.json` 의 앱 ID 다", async () => {
  await renderScreen(<UpdateScreen />);
  await fireEvent.press(screen.getByRole("button", { name: "업데이트" }));
  expect(jest.mocked(Linking.openURL).mock.calls).toEqual([[`https://play.google.com/store/apps/details?id=${appJson.expo.android.package}`]]);
});

test("상태 줄의 띠 아래에 제목과 할 일 하나뿐이다", async () => {
  await renderScreen(<UpdateScreen />);
  expect(screen.getByTestId("status-band")).toHaveStyle({ height: 40, backgroundColor: colors["header-bg"] });
  expect(screen.getByRole("heading", { name: "업데이트가 필요해요" })).toBeOnTheScreen();
  expect(screen.getAllByRole("button")).toHaveLength(1);
  expect(screen.queryByRole("link")).toBeNull();
});

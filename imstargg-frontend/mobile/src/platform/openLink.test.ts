import { Linking } from "react-native";
import { openLink } from "./openLink";

test("바깥 주소를 연다", () => {
  jest.mocked(Linking.openURL).mockResolvedValue(undefined);
  openLink("https://imstargg.com/terms");
  expect(Linking.openURL).toHaveBeenCalledWith("https://imstargg.com/terms");
});

test("열지 못해도 던지지 않는다", async () => {
  const unhandled = jest.fn();
  process.on("unhandledRejection", unhandled);
  jest.mocked(Linking.openURL).mockRejectedValue(new Error("열 수 있는 브라우저가 없다"));
  expect(() => openLink("https://imstargg.com/terms")).not.toThrow();
  await new Promise(setImmediate);
  process.off("unhandledRejection", unhandled);
  expect(unhandled).not.toHaveBeenCalled();
});

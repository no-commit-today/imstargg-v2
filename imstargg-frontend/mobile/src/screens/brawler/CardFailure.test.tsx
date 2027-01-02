import { fireEvent, screen } from "@testing-library/react-native";
import type { ComponentProps } from "react";
import { renderScreen } from "../../../tests/setup/render";
import { CardFailure } from "./CardFailure";

const retry = jest.fn();
const show = (props: Partial<ComponentProps<typeof CardFailure>> = {}) => renderScreen(<CardFailure offline={false} retrying={false} retry={retry} {...props} />);
const again = () => screen.getByRole("button", { name: "다시 시도" });

test("받지 못한 것을 알리고 누르면 다시 받는다", async () => {
  await show();
  expect(screen.getByText("통계를 불러오지 못했어요")).toBeOnTheScreen();
  await fireEvent.press(again());
  expect(retry).toHaveBeenCalledTimes(1);
  await screen.unmount();
  await show({ message: "랭킹을 불러오지 못했어요", retrying: true });
  expect(screen.getByText("랭킹을 불러오지 못했어요")).toBeOnTheScreen();
  expect(again()).toBeBusy();
});

test("연결이 없으면 무엇을 받다가도 연결 없음이다", async () => {
  await show({ offline: true, message: "랭킹을 불러오지 못했어요" });
  expect(screen.getByText("인터넷에 연결되지 않았어요")).toBeOnTheScreen();
  expect(screen.queryByText("랭킹을 불러오지 못했어요")).toBeNull();
});

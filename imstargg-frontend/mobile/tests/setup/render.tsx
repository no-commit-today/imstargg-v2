import type { QueryClient } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Dimensions } from "react-native";
import { RootProviders } from "~/features/root/RootProviders";
import { createQueryClient } from "~/platform/queryClient";

/** 시안의 안드로이드 기기. 크기는 `layout.js` 가 정한다. */
const INSETS = { top: 40, bottom: 24, left: 0, right: 0 };

const clients: QueryClient[] = [];

/** 실제 앱의 뿌리와 같이 감싸 그린다. 테스트마다 새 클라이언트다. `goTo` 는 화면의 주소를 바꾼다. */
export async function renderScreen(ui: ReactElement) {
  const client = createQueryClient();
  clients.push(client);
  const { width, height } = Dimensions.get("window");
  const root = (location: string) => (
    <RootProviders client={client} location={location} initialMetrics={{ frame: { x: 0, y: 0, width, height }, insets: INSETS }}>
      {ui}
    </RootProviders>
  );
  const view = await render(root("/"));
  return { ...view, goTo: (location: string) => view.rerender(root(location)) };
}

/** 목록에 화면의 크기를 알린다. Jest 는 자리를 재지 않아 창의 높이만큼만 그린다. 나머지는 시계를 보내는 동안 열 줄씩 그려진다. */
export async function layOutList() {
  const list = screen.getByTestId("scroll");
  const { width, height } = Dimensions.get("window");
  await fireEvent(list, "layout", { nativeEvent: { layout: { x: 0, y: 0, width, height } } });
  await fireEvent(list, "contentSizeChange", width, 10 * height);
}

// 남은 조회의 정리 타이머(한 시간)가 Jest 를 붙잡지 않게 비운다.
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

import type { QueryClient } from "@tanstack/react-query";
import { render } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { Dimensions } from "react-native";
import { RootProviders } from "~/features/root/RootProviders";
import { createQueryClient } from "~/platform/queryClient";

/** 시안의 안드로이드 기기. */
const SIZE = { width: 412, height: 915 };
const PHONE = { frame: { x: 0, y: 0, ...SIZE }, insets: { top: 40, bottom: 24, left: 0, right: 0 } };

// Jest 의 창은 폭 750 에 글자 2배다. 시험이 창을 바꿔도 다음 시험은 다시 이 기기에서 시작한다
beforeEach(() => Dimensions.set({ window: { ...SIZE, scale: 2.625, fontScale: 1 } }));

const clients: QueryClient[] = [];

/** 실제 앱의 뿌리와 같이 감싸 그린다. 테스트마다 새 클라이언트다. `goTo` 는 화면의 주소를 바꾼다. */
export async function renderScreen(ui: ReactElement) {
  const client = createQueryClient();
  clients.push(client);
  const root = (location: string) => (
    <RootProviders client={client} location={location} initialMetrics={PHONE}>
      {ui}
    </RootProviders>
  );
  const view = await render(root("/"));
  return { ...view, goTo: (location: string) => view.rerender(root(location)) };
}

// 남은 조회의 정리 타이머(5분)가 Jest 를 붙잡지 않게 비운다.
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

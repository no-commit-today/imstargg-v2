import { QueryClientProvider, type QueryClient } from "@tanstack/react-query";
import { render } from "@testing-library/react-native";
import type { ReactElement } from "react";
import { createQueryClient } from "~/platform/queryClient";

const clients: QueryClient[] = [];

/** 실제 앱과 같은 QueryClient 로 감싸 그린다. 테스트마다 새 클라이언트다. */
export function renderScreen(ui: ReactElement) {
  const client = createQueryClient();
  clients.push(client);
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

// 남은 조회의 정리 타이머(5분)가 Jest 를 붙잡지 않게 비운다.
afterEach(() => {
  for (const client of clients.splice(0)) client.clear();
});

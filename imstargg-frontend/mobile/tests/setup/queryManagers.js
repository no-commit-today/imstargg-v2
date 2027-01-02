/* global jest, beforeEach */
// 조회를 멈추는 두 상태(연결 · 앱이 앞에 있는가)를 시험마다 처음으로 되돌린다. 앞 시험이 끊어 둔 것이 다음 시험의 첫 그림에 새지 않는다.
// jest-expo 의 빈 가짜로는 연결 상태를 듣는 뿌리 레이아웃이 멈추므로, 기기에 닿는 둘만 바꾸고 연결된 것으로 답한다.
jest.mock("expo-network", () => ({
  ...jest.requireActual("expo-network"),
  addNetworkStateListener: jest.fn(),
  getNetworkStateAsync: jest.fn(),
}));

const { focusManager, onlineManager } = require("@tanstack/react-query");
const { addNetworkStateListener, getNetworkStateAsync, NetworkStateType } = require("expo-network");

function connect() {
  addNetworkStateListener.mockReset().mockReturnValue({ remove: () => undefined });
  getNetworkStateAsync.mockReset().mockResolvedValue({ type: NetworkStateType.WIFI, isConnected: true });
}

// 뿌리 레이아웃은 시험이 시작되기 전, 읽힐 때 묻는다
connect();
beforeEach(() => {
  connect();
  onlineManager.setOnline(true);
  focusManager.setFocused(undefined);
});

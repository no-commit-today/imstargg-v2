import { useState, type ReactNode } from "react";
import { Button } from "~/ds/Button";
import { StateView } from "~/ds/StateView";
import { recheckOnline } from "~/platform/queryManagers";

/** 연결이 없어 찾지 못한다. 연결되면 멈춰 있던 검색이 스스로 이어지므로 연결만 다시 묻는다. */
export function OfflineState(): ReactNode {
  const [checking, setChecking] = useState(false);
  const check = () => {
    setChecking(true);
    void recheckOnline().finally(() => setChecking(false));
  };
  return (
    <StateView
      type="offline"
      message="인터넷에 연결되지 않았어요"
      action={<Button variant="secondary" busy={checking} onPress={check}>다시 시도</Button>}
    />
  );
}

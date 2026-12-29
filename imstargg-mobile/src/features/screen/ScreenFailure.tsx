import { useRouter } from "expo-router";
import { useState, type ReactNode } from "react";
import { StyleSheet } from "react-native";
import { routes } from "@/lib/routes";
import { Button } from "~/ds/Button";
import { Gutter } from "~/ds/Gutter";
import { PageState } from "~/ds/StateView";
import { space } from "~/ds/tokens";
import { recheckOnline } from "~/platform/queryManagers";
import { useIsOnline } from "~/platform/useIsOnline";
import { ScreenScroll } from "./ScreenScroll";

type Props = { retrying: boolean; onRetry: () => void };

/** 화면의 주인을 받지 못했다. 기기에 연결이 있으면 오류, 없으면 연결 없음이다. */
export function ScreenFailure(props: Props) {
  return <Frame>{useIsOnline() ? <Failed {...props} /> : <Offline />}</Frame>;
}

/** 연결과 상관없는 오류. */
export function ScreenError(props: Props) {
  return <Frame><Failed {...props} /></Frame>;
}

const Frame = ({ children }: { children: ReactNode }) => (
  <ScreenScroll menu={null}>
    <Gutter style={styles.page}>{children}</Gutter>
  </ScreenScroll>
);

function Failed({ retrying, onRetry }: Props) {
  const router = useRouter();
  return (
    <PageState
      type="error"
      title="문제가 발생했어요"
      actions={
        <>
          <Button variant="primary" icon="refresh-cw" busy={retrying} onPress={onRetry}>다시 시도</Button>
          <Button variant="secondary" role="link" onPress={() => router.dismissTo(routes.home())}>홈으로</Button>
        </>
      }
    />
  );
}

/** 연결되면 멈춰 있던 조회가 스스로 이어지므로 연결만 다시 묻는다. */
function Offline() {
  const [checking, setChecking] = useState(false);
  const check = () => {
    setChecking(true);
    void recheckOnline().finally(() => setChecking(false));
  };
  return (
    <PageState
      type="offline"
      title="인터넷에 연결되지 않았어요"
      actions={<Button variant="primary" icon="refresh-cw" busy={checking} onPress={check}>다시 시도</Button>}
    />
  );
}

const styles = StyleSheet.create({ page: { paddingTop: space[16] } });

import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import { IconButton } from "~/ds/Button";
import { announce } from "~/platform/announce";
import { copyText } from "~/platform/clipboard";

const RESULT_SHOWN_MS = 2000;

/** 태그를 복사하는 그림 버튼. 결과는 잠깐 바뀌는 그림으로 보이고 읽어 준다. `tag` 는 `#` 까지다. */
export function TagCopyButton({ tag }: { tag: string }) {
  // 같은 결과가 이어져도 시간을 다시 세게 결과마다 새 객체로 둔다
  const [result, setResult] = useState<{ copied: boolean } | null>(null);
  const lastAttempt = useRef(0);
  useEffect(() => {
    if (!result) return;
    const timer = setTimeout(() => setResult(null), RESULT_SHOWN_MS);
    return () => {
      clearTimeout(timer);
      // 가려진 화면은 상태가 남는다. 돌아왔을 때 방금 복사한 것처럼 보이지 않게 한다
      setResult((now) => (now === result ? null : now));
    };
  }, [result]);

  const copy = async () => {
    const attempt = ++lastAttempt.current;
    const copied = await copyText(tag);
    // 늦게 끝난 앞 시도는 나중 결과를 덮지 않는다
    if (attempt !== lastAttempt.current) return;
    setResult({ copied });
    announce(copied ? "태그를 복사했어요" : "태그를 복사하지 못했어요");
  };

  const failed = result?.copied === false;
  return (
    <View style={styles.inLine}>
      <IconButton
        icon={failed ? "circle-alert" : result ? "check" : "copy"}
        iconSize={16}
        color={failed ? "down" : undefined}
        label={`태그 ${tag} 복사`}
        onPress={() => void copy()}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // 누르는 상자 44 가 글자 줄(높이 16)을 늘리지 않게 한다
  inLine: { marginVertical: -14, marginHorizontal: -12 },
});

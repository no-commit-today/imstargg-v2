import type { ReactNode } from "react";
import { StyleSheet } from "react-native";
import type { PlayerBattleResult } from "@/domains/battle/teams";
import { Text } from "~/ds/Text";
import { resultText } from "./battleRows";

/** 무승부와 순위에는 승패의 색을 입히지 않는다. */
const TONES = { victory: "up", defeat: "down", draw: "ink", rank: "ink" } as const;

/** 전투 결과. 면 없이 색 글자로 보인다. */
export function ResultText({ result }: { result: PlayerBattleResult }): ReactNode {
  return <Text type="data-strong" color={TONES[result.type]} lines={1} style={styles.whole}>{resultText(result)}</Text>;
}

const styles = StyleSheet.create({
  // 기기의 글자는 저절로 줄지 않는다. 미리보기도 같게 한다
  whole: { flexShrink: 0 },
});

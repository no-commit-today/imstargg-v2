import { Platform, StyleSheet, TextInput, View } from "react-native";
import { useFontScale } from "./fontScale";
import { useColors } from "./Surface";
import { Text, textStyle } from "./Text";
import { radius, space, textStyles } from "./tokens";

type Props = {
  /** 칸 위에 보이는 이름. 칸의 읽는 이름이기도 하다. */
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  /** 이보다 길게 적지 못한다. 적은 만큼과 함께 아래에 보인다. */
  maxLength: number;
  /** 보이는 줄 수. 더 길면 칸 안에서 민다. */
  lines?: number;
};

const count = (length: number) => length.toLocaleString("en-US");

/** 여러 줄을 적는 칸. */
export function TextArea({ label, value, onValueChange, maxLength, lines = 6 }: Props) {
  const colors = useColors();
  const scale = useFontScale();
  return (
    <View style={styles.block}>
      {/* 칸이 이 이름으로 읽힌다 */}
      <Text type="body-compact-strong" color="ink-2" aria-hidden>{label}</Text>
      <TextInput
        multiline
        aria-label={label}
        value={value}
        onChangeText={onValueChange}
        maxLength={maxLength}
        allowFontScaling={false}
        cursorColor={colors.ink}
        selectionHandleColor={colors.ink}
        // 안드로이드는 고른 글의 바탕을 이 색으로 그대로 칠해 글자가 묻힌다
        selectionColor={Platform.OS === "ios" ? colors.ink : undefined}
        style={[
          textStyle("field", scale),
          styles.input,
          { height: lines * textStyles.field.lineHeight * scale + 2 * space[12], color: colors.ink, backgroundColor: colors["control-bg"] },
        ]}
      />
      <Text type="caption" color="ink-3" align="right">{`${count(value.length)} / ${count(maxLength)}`}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  block: { gap: space[8] },
  // 안드로이드는 적지 않으면 글을 칸의 가운데에서 시작한다
  input: { padding: space[12], borderRadius: radius[12], textAlignVertical: "top" },
});

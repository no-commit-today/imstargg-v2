import { useImperativeHandle, useRef, type Ref } from "react";
import { Platform, StyleSheet, TextInput, View, type HostInstance, type TextInputInstance } from "react-native";
import { IconButton } from "./Button";
import { useFontScale } from "./fontScale";
import { Icon } from "./Icon";
import { useColors } from "./Surface";
import { textStyle } from "./Text";
import { radius, sizes, space } from "./tokens";
import { TOUCH_MIN } from "./touch";

const HEIGHT = sizes["control-h"];
const ICON = 20;

type Props = {
  /** 칸의 이름. 화면에는 쓰지 않고 읽어 준다. */
  label: string;
  /** 이 칸에서 찾을 수 있는 것. */
  placeholder: string;
  value: string;
  onValueChange: (value: string) => void;
  /** 자판의 검색을 누르면 적은 글을 보낸다. */
  onSubmit?: (value: string) => void;
  /** 값이 있을 때 지우기 버튼을 보인다. */
  clearable?: boolean;
  /** 처음 나타날 때 스스로 초점을 받는다. */
  autoFocus?: boolean;
  /** 글을 적는 칸. 화면이 초점을 옮길 때 쓴다. */
  ref?: Ref<HostInstance>;
};

/** 검색어를 적는 칸. */
export function SearchField({ label, placeholder, value, onValueChange, onSubmit, clearable = true, autoFocus = false, ref }: Props) {
  const input = useRef<TextInputInstance>(null);
  useImperativeHandle(ref, () => input.current!, []);
  const colors = useColors();
  const scale = useFontScale();
  const clear = () => {
    onValueChange("");
    input.current?.focus();
  };
  return (
    <View style={[styles.box, { backgroundColor: colors["control-bg"] }]}>
      <View style={styles.icon}>
        <Icon name="search" size={ICON} color={colors["ink-3"]} />
      </View>
      <TextInput
        ref={input}
        role="searchbox"
        aria-label={label}
        placeholder={placeholder}
        value={value}
        autoFocus={autoFocus}
        onChangeText={onValueChange}
        onSubmitEditing={onSubmit && (({ nativeEvent }) => onSubmit(nativeEvent.text))}
        autoCorrect={false}
        autoCapitalize="none"
        autoComplete="off"
        enterKeyHint="search"
        allowFontScaling={false}
        placeholderTextColor={colors["ink-3"]}
        cursorColor={colors.ink}
        selectionHandleColor={colors.ink}
        // 안드로이드는 고른 글의 바탕을 이 색으로 그대로 칠해 글자가 묻힌다
        selectionColor={Platform.OS === "ios" ? colors.ink : undefined}
        style={[textStyle("field", scale), styles.input, { color: colors.ink }]}
      />
      {clearable && value ? <IconButton icon="x" label="지우기" onPress={clear} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: "row", alignItems: "center", gap: space[8], height: HEIGHT, borderRadius: radius[12] },
  icon: { position: "absolute", left: space[12], pointerEvents: "none" },
  // 안드로이드의 입력 칸은 hitSlop 을 받지 않아 칸 자체를 보이는 상자보다 크게 두고, 돋보기를 눌러도 적게 그 자리까지 덮는다
  input: {
    flex: 1,
    minWidth: 0,
    height: TOUCH_MIN,
    marginVertical: (HEIGHT - TOUCH_MIN) / 2,
    padding: 0,
    paddingLeft: space[12] + ICON + space[8],
  },
});

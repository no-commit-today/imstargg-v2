import { useRef, type RefObject } from "react";
import { FlatList, Pressable, StyleSheet, View, type HostInstance } from "react-native";
import { GameImage } from "./GameImage";
import { Icon } from "./Icon";
import { PressScale, Turn } from "./motion";
import { AnchoredOverlay } from "./overlay/AnchoredOverlay";
import { useAnchor } from "./overlay/useAnchor";
import { BORDER, firstRow, listHeight, PAD } from "./selectList";
import { useColors } from "./Surface";
import { Text } from "./Text";
import { radius, sizes, space } from "./tokens";
import { TOUCH_MIN, touchSlop } from "./touch";

const HEIGHT = sizes["control-h"];
/** 줄이 위아래로 붙어 hitSlop 으로 넓힐 수 없으므로 줄 자체를 누르는 범위만큼 높인다. */
const ROW = TOUCH_MIN;
const MIN_WIDTH = 200;

export type SelectOption<V extends string> = {
  value: V;
  label: string;
  /** 닫힌 셀렉트에 보이는 짧은 글. 없으면 label 이다. 읽는 이름은 늘 label 이다. */
  closedLabel?: string;
  /** 글자 앞의 게임 그림. */
  image?: string | null;
};

type Props<V extends string> = {
  /** 고르는 것의 이름. 화면에는 쓰지 않고 읽어 준다. */
  label: string;
  value: V;
  options: readonly SelectOption<V>[];
  /** 고른 줄을 다시 누르면 부르지 않는다. */
  onValueChange: (value: V) => void;
  /** bar 거르기 줄과 카드 머리 · field 검색 칸과 나란히 놓는 자리. */
  size?: "bar" | "field";
};

/** 지금 값을 보이고, 누르면 뜨는 목록에서 하나를 고르는 칸. */
export function Select<V extends string>({ label, value, options, onValueChange, size = "bar" }: Props<V>) {
  const colors = useColors();
  const trigger = useRef<HostInstance>(null);
  const selectedRow = useRef<HostInstance>(null);
  const { anchor, open, close } = useAnchor(trigger);
  const current = options.find((option) => option.value === value);
  const width = Math.max(MIN_WIDTH, anchor?.box.width ?? 0);
  const choose = (next: V) => {
    close();
    if (next !== value) onValueChange(next);
  };
  return (
    <>
      <Pressable
        ref={trigger}
        role="combobox"
        aria-label={current ? `${label}, ${current.label}` : label}
        aria-expanded={anchor !== null}
        onPress={open}
        hitSlop={touchSlop({ height: HEIGHT })}
        style={[styles.trigger, size === "bar" && styles.barTrigger]}
      >
        {({ pressed }) => (
          <PressScale pressed={pressed} style={[styles.face, styles[size], { backgroundColor: colors[pressed ? "fill-hover" : "control-bg"] }]}>
            <GameImage src={current?.image} style={styles.image} />
            <Text type="body-compact-strong" lines={1} style={styles.text}>{current?.closedLabel ?? current?.label}</Text>
            <Turn on={anchor !== null}>
              <Icon name="chevron-down" size={size === "bar" ? 16 : 20} color={colors["ink-2"]} />
            </Turn>
          </PressScale>
        )}
      </Pressable>
      {anchor ? (
        <AnchoredOverlay
          anchor={anchor}
          width={width}
          height={listHeight(options.length, ROW)}
          onClose={close}
          opener={trigger}
          start={selectedRow}
        >
          {(room) => (
            <Options
              value={value}
              options={options}
              onSelect={choose}
              selectedRow={selectedRow}
              minWidth={width}
              height={listHeight(options.length, ROW, room)}
            />
          )}
        </AnchoredOverlay>
      ) : null}
    </>
  );
}

type OptionsProps<V extends string> = Pick<Props<V>, "value" | "options"> & {
  onSelect: (value: V) => void;
  selectedRow: RefObject<HostInstance | null>;
  /** 창의 크기. 테두리까지다. */
  minWidth: number;
  height: number;
};

/** 뜨는 목록. 셀렉트가 놓인 면이 아니라 떠 있는 창의 색을 받게 따로 둔다. */
function Options<V extends string>({ value, options, onSelect, selectedRow, minWidth, height }: OptionsProps<V>) {
  const colors = useColors();
  const selected = options.findIndex((option) => option.value === value);
  return (
    <View role="radiogroup" collapsable={false}>
      {/* 역할을 스크롤 뷰에 주면 안드로이드의 읽기 도구가 목록을 밀지 못한다 */}
      <FlatList
        data={options}
        keyExtractor={(option) => option.value}
        getItemLayout={(_, index) => ({ length: ROW, offset: PAD + ROW * index, index })}
        initialScrollIndex={firstRow(selected, options.length, ROW, height)}
        // 안드로이드는 화면 밖의 줄을 떼어 놓는다. 목록이 고른 줄로 밀리기 전에 보낸 읽기 초점이 떼어 놓은 줄에서 사라진다
        removeClippedSubviews={false}
        keyboardShouldPersistTaps="handled"
        style={[styles.list, { minWidth: minWidth - BORDER, height: height - BORDER }]}
        contentContainerStyle={styles.rows}
        renderItem={({ item, index }) => (
          <Pressable
            ref={index === selected ? selectedRow : undefined}
            role="radio"
            aria-checked={index === selected}
            onPress={() => onSelect(item.value)}
            style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors["fill-hover"] }]}
          >
            <View style={styles.check}>{index === selected ? <Icon name="check" size={16} color={colors.ink} /> : null}</View>
            <GameImage src={item.image} style={styles.image} />
            <Text type={index === selected ? "body-compact-strong" : "body-compact"} lines={1} style={styles.text}>{item.label}</Text>
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  trigger: { justifyContent: "center", height: HEIGHT, maxWidth: "100%" },
  // 줄에서는 보이는 높이만 차지한다. 누르는 높이가 카드 머리를 늘리지 않는다
  barTrigger: { marginVertical: (sizes["control-h-dense"] - HEIGHT) / 2 },
  face: { flexDirection: "row", alignItems: "center" },
  bar: { gap: space[4], height: sizes["control-h-dense"], paddingLeft: space[12], paddingRight: space[8], borderRadius: 10 },
  field: { gap: space[8], height: HEIGHT, paddingLeft: space[16], paddingRight: space[12], borderRadius: radius[12] },
  image: { width: 20, height: 20 },
  text: { flexShrink: 1 },
  list: { flexGrow: 0 },
  rows: { padding: PAD },
  row: { flexDirection: "row", alignItems: "center", gap: space[8], height: ROW, paddingLeft: space[8], paddingRight: space[12], borderRadius: radius[8] },
  // 고르지 않은 줄도 자리를 비워 글자를 한 줄에 맞춘다
  check: { width: 16, height: 16 },
});

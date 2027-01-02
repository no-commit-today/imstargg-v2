import { View, type DimensionValue } from "react-native";
import { useFontScale } from "./fontScale";
import { useDelayed } from "./motion";
import { useColors } from "./Surface";
import { radius, sizes } from "./tokens";

/** 이 안에 끝나는 응답에서는 덩어리가 번쩍이지 않는다. */
const DELAY_MS = 300;

const FACE = sizes["avatar-32"];
const SHAPES = {
  line: { width: "100%", height: 16, corner: 4 },
  /** 폭은 브롤러 초상 32 와 같다. */
  portrait: { width: 52, height: FACE, corner: 6 },
  avatar: { width: FACE, height: FACE, corner: 6 },
  /** 크기와 비율은 감싼 칸이 정한다. */
  fill: { width: "100%", height: "100%", corner: null },
} as const;

type Props = {
  /** line 은 글자 자리라 글자 배율을 따라 높아진다. portrait 와 avatar 는 얼굴 · 버튼처럼 배율을 따르지 않는 자리다. fill 은 칸을 다 채운다. */
  shape?: keyof typeof SHAPES;
  width?: DimensionValue;
  height?: number;
  corner?: keyof typeof radius;
  /** 보이던 값을 다시 받을 때. 숫자 · 빈칸 · 덩어리로 끊기지 않게 300ms 를 기다리지 않는다. */
  now?: boolean;
};

/** 불러오는 동안 값이 올 자리를 채우는 덩어리. 자리는 처음부터 잡는다. */
export function Skeleton({ shape = "line", width, height, corner, now = false }: Props) {
  const usual = SHAPES[shape];
  const tall = height ?? usual.height;
  const rounded = corner ?? usual.corner;
  const scale = useFontScale();
  const line = useColors().line;
  const waited = useDelayed(true, DELAY_MS);
  const shown = now || waited;
  return (
    <View
      aria-hidden
      style={{
        width: width ?? usual.width,
        height: shape === "line" && typeof tall === "number" ? tall * scale : tall,
        borderRadius: rounded === null ? 0 : radius[rounded],
        backgroundColor: shown ? line : undefined,
      }}
    />
  );
}

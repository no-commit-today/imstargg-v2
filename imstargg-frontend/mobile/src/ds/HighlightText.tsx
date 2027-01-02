import type { StyleProp, ViewStyle } from "react-native";
import { Text } from "./Text";

/** 글자 묶음마다: 맞은 글자의 묶음, 맞은 것이 없을 때의 색, 맞은 글자 옆의 나머지 색. */
const LOOKS = {
  "body-compact-strong": { mark: "mark", plain: "ink", rest: "ink-2" },
  "body-compact": { mark: "mark", plain: "ink", rest: "ink-2" },
  data: { mark: "data-mark", plain: "ink-3", rest: "ink-3" },
  caption: { mark: "caption-mark", plain: "ink-3", rest: "ink-3" },
} as const;

type Props = {
  /** 이름은 body-compact-strong(표) · body-compact(미리보기), 작은 줄은 data(표) · caption(미리보기). */
  type: keyof typeof LOOKS;
  text: string;
  /** 앞뒤 공백은 빼고 본다. 비면 굵게 하지 않는다. */
  query: string;
  /** 자리만 준다. */
  style?: StyleProp<ViewStyle>;
};

/** 검색어와 맞은 첫 자리를 굵게 한 한 줄. 넘치면 끝을 줄인다. */
export function HighlightText({ type, text, query, style }: Props) {
  const { mark, plain, rest } = LOOKS[type];
  const wanted = query.trim();
  const start = wanted ? text.toLowerCase().indexOf(wanted.toLowerCase()) : -1;
  if (start < 0) return <Text type={type} color={plain} lines={1} style={style}>{text}</Text>;
  const end = start + wanted.length;
  return (
    <Text type={type} color={rest} lines={1} style={style}>
      {text.slice(0, start)}
      <Text type={mark}>{text.slice(start, end)}</Text>
      {text.slice(end)}
    </Text>
  );
}

import Svg, { Path } from "react-native-svg";
import { ICONS } from "./icons";

export type IconName = keyof typeof ICONS;

type Props = {
  name: IconName;
  color: string;
  /** 한 변. 버튼 20, 글자 옆 16, 표 머리 14, 스타플레이어의 별 12. 글자 배율을 따라 커지지 않는다. */
  size?: 12 | 14 | 16 | 20;
  /** 스타플레이어의 별처럼 안을 채운다. */
  filled?: boolean;
};

/** 선 아이콘. 늘 꾸밈이라 읽지 않는다. 뜻은 옆 글자나 버튼의 aria-label 에 둔다. */
export function Icon({ name, color, size = 20, filled = false }: Props) {
  return (
    <Svg aria-hidden width={size} height={size} viewBox="0 0 24 24">
      <Path
        d={ICONS[name]}
        fill={filled ? color : "none"}
        stroke={color}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

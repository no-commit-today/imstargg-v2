import { Star } from "lucide-react";

/** 스타플레이어 표시(README ResultBadge): 어두운 칸에 노란 별. 이름은 화면 밖 글자와 마우스를 올리면 뜨는 이름에 둔다. */
export function StarPlayerMark() {
  return (
    <span className="isg-star" title="스타플레이어">
      <Star className="isg-icon" aria-hidden="true" />
      <span className="isg-sr">스타플레이어</span>
    </span>
  );
}

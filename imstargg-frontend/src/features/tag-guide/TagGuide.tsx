"use client";

import { useState } from "react";
import { SegmentedControl } from "@/ds/components";

export type TagGuideType = "player" | "club";

type Step = { caption: string; src: string; width: number; height: number; alt: string };

/** 문구와 그림은 디자인 시스템 TagGuide 표 그대로다. */
const STEPS: Record<TagGuideType, Step[]> = {
  player: [
    {
      caption: "로비 왼쪽 위 프로필을 눌러요",
      src: "/assets/tag-guide-player-1.webp",
      width: 800,
      height: 400,
      alt: "브롤스타즈 로비 왼쪽 위의 프로필 버튼",
    },
    {
      caption: "프로필 사진 아래가 플레이어 태그예요",
      src: "/assets/tag-guide-player-2.webp",
      width: 600,
      height: 300,
      alt: "프로필 화면의 프로필 사진 아래에 있는 플레이어 태그",
    },
  ],
  club: [
    {
      caption: "로비 오른쪽 클럽을 눌러요",
      src: "/assets/tag-guide-club-1.webp",
      width: 760,
      height: 380,
      alt: "브롤스타즈 로비 오른쪽의 클럽 버튼",
    },
    {
      caption: "오른쪽 위 인원수를 눌러요",
      src: "/assets/tag-guide-club-2.webp",
      width: 680,
      height: 340,
      alt: "클럽 채팅 화면 오른쪽 위의 인원수 버튼",
    },
    {
      caption: "클럽 태그를 확인해요",
      src: "/assets/tag-guide-club-3.webp",
      width: 600,
      height: 300,
      alt: "클럽 정보 화면의 클럽 태그",
    },
  ],
};

const TYPE_OPTIONS = [
  { value: "player", label: "플레이어 태그" },
  { value: "club", label: "클럽 태그" },
] as const;

export type TagGuideProps = {
  /** 처음 보이는 쪽. 기본 플레이어 태그, 클럽 없음 화면에서만 club. */
  initialType?: TagGuideType;
};

/** 태그 찾는 법 안내(README TagGuide): 고르는 묶음 + 단계 목록. 창은 TagGuideDialog 가 감싼다. */
export function TagGuide({ initialType = "player" }: TagGuideProps) {
  const [type, setType] = useState<TagGuideType>(initialType);
  return (
    <div className="isg-guide">
      <SegmentedControl label="태그 종류" value={type} options={TYPE_OPTIONS} onValueChange={setType} />
      <ol className="isg-guide__steps">
        {STEPS[type].map((step, i) => (
          <li key={step.src} className="isg-guide__step">
            <p className="isg-guide__cap">
              <span className="isg-guide__num" aria-hidden="true">
                {i + 1}
              </span>
              {step.caption}
            </p>
            {/* eslint-disable-next-line @next/next/no-img-element -- 고정 크기 안내 그림, 창이 열릴 때만 받는다 */}
            <img className="isg-guide__img" src={step.src} width={step.width} height={step.height} alt={step.alt} />
          </li>
        ))}
      </ol>
    </div>
  );
}

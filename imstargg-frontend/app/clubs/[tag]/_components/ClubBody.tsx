"use client";

import { useMemo, useState } from "react";
import clsx from "clsx";
import { SegmentedControl, type ChoiceOption } from "@/ds/components";
import type { Club } from "@/domains/club/model";
import { AdUnit } from "@/web/ads/AdUnit";
import { AD_SLOTS } from "@/web/ads/slots";
import { toDistribution } from "../_lib/clubView";
import { ClubMembers } from "./ClubMembers";
import { TrophyDistribution } from "./TrophyDistribution";

type View = "members" | "dist";
const VIEW_OPTIONS: readonly ChoiceOption<View>[] = [
  { value: "members", label: "멤버" },
  { value: "dist", label: "트로피 분포" },
];

/**
 * 멤버 · 트로피 분포(보드 ClubDesktop 5–7 · ClubMobile 5–8). 1024 이상은 두 단(멤버 `flex: 999 1 720px` + 사이드 300,
 * 1024 에서는 사이드가 아래로 내려간다), 1024 미만은 보기 전환 세그먼트로 하나만 보인다(조절 view, CSS 로만 숨긴다).
 * 광고는 멤버가 있을 때만 그 아래(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 7절: 데이터가 있는 화면의 콘텐츠 아래).
 */
export function ClubBody({ club }: { club: Club }) {
  const [view, setView] = useState<View>("members");
  const dist = useMemo(() => toDistribution(club.members, club.requiredTrophies), [club.members, club.requiredTrophies]);
  return (
    <>
      <SegmentedControl
        label="보기 전환"
        value={view}
        options={VIEW_OPTIONS}
        onValueChange={setView}
        fill
        className="lg:hidden"
      />
      <div className="flex flex-col gap-16 lg:flex-row lg:flex-wrap lg:items-start lg:gap-24">
        <ClubMembers members={club.members} className={clsx("lg:flex-[999_1_720px]", view === "dist" && "max-lg:hidden")} />
        <TrophyDistribution view={dist} className={clsx("lg:flex-[1_1_300px]", view === "members" && "max-lg:hidden")} />
      </div>
      {club.members.length > 0 ? <AdUnit slot={AD_SLOTS.clubDetail} /> : null}
    </>
  );
}

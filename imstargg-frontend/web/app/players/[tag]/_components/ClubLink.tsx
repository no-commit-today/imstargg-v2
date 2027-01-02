"use client";

import Link from "next/link";
import { CLUB_FALLBACK_SRC, GameImage } from "@/ds/components";
import { markListOpen } from "@/features/renewal/listOpen";
import type { ProfileView } from "../_lib/headerView";

/** 머리의 클럽 링크: 클럽 배지가 응답에 없어 고정 클럽 그림이다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 7절). */
export function ClubLink({ club, wide }: { club: NonNullable<ProfileView["club"]>; wide?: boolean }) {
  return (
    <Link
      href={club.href}
      // 요청을 줄이려 끈다. loading 이 없는 동적 주소(클럽 상세)의 미리 받기는 라우터 상태만 받고 쪽 데이터(클럽 로더)는 부르지 않는다.
      prefetch={false}
      onNavigate={() => markListOpen("club", club.tag)}
      className={wide ? "isg-profile__club isg-profile__wide" : "isg-profile__club"}
    >
      <GameImage src={CLUB_FALLBACK_SRC} alt="" />
      <span>{club.name}</span>
    </Link>
  );
}

import type { ReactNode } from "react";
import { FoldCard } from "@/ds/components";
import type { Club } from "@/domains/club/model";
import type { RenewalResponse } from "@/domains/renewal/dto";
import { PAGE_CONTENT } from "@/shell/pageContent";
import { toClubHead, toClubRecords } from "../_lib/clubView";
import { ClubBody } from "./ClubBody";
import { ClubHead } from "./ClubHead";

/**
 * 클럽 상세의 본문(보드 ClubDesktop · ClubMobile, main 안). 차례: 머리(띠 · 기록 띠) → (보기 전환) → 멤버 · 트로피 분포
 * → 광고 → (1024 미만) 클럽 소개 접는 카드. 클럽 값은 서버가 받은 그대로 쓰고, 갱신이 끝나면 router.refresh 가 새 값을 준다.
 * 머리의 띠는 화면 폭을 다 쓰고 헤더에 붙어야 해 내용 묶음(PAGE_CONTENT) 밖에 둔다.
 */
export function ClubScreen({ club, renewal, children }: { club: Club; renewal: RenewalResponse | null; children?: ReactNode }) {
  const head = toClubHead(club);
  return (
    <>
      <ClubHead head={head} records={toClubRecords(club)} renewal={renewal} />
      <div className={`${PAGE_CONTENT} flex flex-1 flex-col gap-16 pt-16 pb-32 lg:gap-24 lg:pt-24 lg:pb-48`}>
        <ClubBody club={club} />
        {head.description ? (
          <FoldCard title="클럽 소개" headingLevel={2} className="lg:hidden">
            <p className="body-compact m-0">{head.description}</p>
          </FoldCard>
        ) : null}
        {children}
      </div>
    </>
  );
}

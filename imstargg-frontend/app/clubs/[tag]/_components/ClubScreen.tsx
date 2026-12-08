import { FoldCard, KeyMetric } from "@/ds/components";
import type { Club } from "@/domains/club/model";
import type { RenewalResponse } from "@/domains/renewal/dto";
import { toClubHead, toClubKpis } from "../_lib/clubView";
import { ClubBody } from "./ClubBody";
import { ClubHead } from "./ClubHead";

/**
 * 클럽 상세의 본문(보드 ClubDesktop · ClubMobile, main 의 flex 항목). 차례: (경로 · 머리) → 지표 넷 → (보기 전환) → 멤버 · 트로피 분포
 * → 광고 → (1024 미만) 클럽 소개 접는 카드. 클럽 값은 서버가 받은 그대로 쓰고, 갱신이 끝나면 router.refresh 가 새 값을 준다.
 */
export function ClubScreen({ club, renewal }: { club: Club; renewal: RenewalResponse | null }) {
  const head = toClubHead(club);
  const kpis = toClubKpis(club);
  return (
    <>
      <ClubHead head={head} renewal={renewal} />
      {/* README KeyMetric 묶음 마크업(보드는 묶음에 이름을 단다). 1024 이상 네 칸 한 줄은 보드 `.l-kpi4`. */}
      <div className="isg-kpi-group lg:grid-cols-4" role="group" aria-label="클럽 핵심 지표">
        <KeyMetric label="총 트로피" value={kpis.trophies} iconUrl="/assets/icon_trophy.webp" />
        <KeyMetric label="멤버" value={kpis.members} sub={kpis.vacancies} />
        <KeyMetric label="평균 트로피" value={kpis.average} />
        <KeyMetric label="필요 트로피" value={kpis.required} />
      </div>
      <ClubBody club={club} />
      {head.description ? (
        <FoldCard title="클럽 소개" headingLevel={2} className="lg:hidden">
          <p className="body-compact m-0">{head.description}</p>
        </FoldCard>
      ) : null}
    </>
  );
}

import Link from "next/link";
import { BrawlerAvatar, ProfileHero, ProfileRecord, ProfileSub } from "@/ds/components";
import type { RenewalResponse } from "@/domains/renewal/dto";
import { RenewalButton } from "@/features/renewal/RenewalButton";
import { TagCopyButton } from "@/features/tag-copy/TagCopyButton";
import { routes } from "@/lib/routes";
import type { ClubHeadView, ClubRecordsView } from "../_lib/clubView";

const TITLE_ID = "club-name";

/**
 * 클럽 머리(README ProfileHero 클럽, 결정 기록 `design-mockups/project/docs/DECISIONS.md` 71장). 플레이어와 같은 띠와 기록 띠다.
 * - 1024 이상: 경로 줄과 소개 두 줄이 띠 안에 들고 유형 칩은 태그 줄에 선다.
 * - 1024 미만: 유형 칩은 태그 아래 셋째 줄(태그 줄에 두면 360 에서 갱신 문구와 겹친다). 소개는 쪽 끝의 접는 카드(ClubScreen)다.
 * 배지가 없거나 깨지면 고정 클럽 그림이다.
 */
export function ClubHead({ head, records, renewal }: { head: ClubHeadView; records: ClubRecordsView; renewal: RenewalResponse | null }) {
  return (
    <ProfileHero
      name={head.name}
      titleId={TITLE_ID}
      crumbs={
        <nav className="isg-profile__wide" aria-label="경로">
          <ol className="isg-profile__crumbs">
            <li>
              <Link href={routes.rankings()}>랭킹</Link>
            </li>
            <li aria-hidden="true">›</li>
            <li>
              <Link href={routes.clubRankings()}>클럽</Link>
            </li>
            <li aria-hidden="true">›</li>
            <li className="min-w-0 truncate">
              <span aria-current="page">{head.name}</span>
            </li>
          </ol>
        </nav>
      }
      face={<BrawlerAvatar type="club" size={64} name={head.name} imageUrl={head.badgeUrl} decorative priority />}
      tagline={
        <>
          <span>{head.tag}</span>
          <TagCopyButton tag={head.tag} />
          {head.typeLabel ? <span className="isg-tag isg-profile__wide">{head.typeLabel}</span> : null}
        </>
      }
      renewal={<RenewalButton type="club" tag={head.tag} initial={renewal} end />}
      records={
        <>
          <ProfileRecord label="총 트로피" value={records.trophies} iconUrl="/assets/icon_trophy.webp" />
          <ProfileRecord label="멤버" value={records.members}>
            <ProfileSub>{records.vacancies}</ProfileSub>
          </ProfileRecord>
          {records.average !== null ? <ProfileRecord label="평균 트로피" value={records.average} /> : null}
          <ProfileRecord label="필요 트로피" value={records.required} />
        </>
      }
    >
      {head.typeLabel ? <span className="isg-tag isg-profile__narrow">{head.typeLabel}</span> : null}
      {head.description ? <p className="isg-profile__intro isg-profile__wide">{head.description}</p> : null}
    </ProfileHero>
  );
}

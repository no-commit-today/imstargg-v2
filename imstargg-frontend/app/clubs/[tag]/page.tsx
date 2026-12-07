import type { Metadata } from "next";
import { clubApi } from "@/domains/club/api";
import { renewalApi } from "@/domains/renewal/api";
import { toClub } from "@/domains/club/model";
import { NotFoundError } from "@/lib/http/errors";
import { buildMetadata } from "@/web/seo";
import { normalizeTag } from "@/lib/tag";
import { routes } from "@/lib/routes";
import { formatNumber } from "@/lib/format";
import { CACHE_SECONDS } from "@/lib/cache";
import { NotFoundView } from "@/components/shared/NotFoundView";
import { ClubContent } from "./_components/ClubContent";
import { SiteHeader } from "@/shell/SiteHeader";

type Params = { params: Promise<{ tag: string }> };

async function loadClub(tag: string) {
  return clubApi.get(tag, { next: { revalidate: CACHE_SECONDS.SHORT } });
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { tag } = await params;
  try {
    const dto = await loadClub(tag);
    const display = `${dto.name} (${dto.tag})`;
    return buildMetadata({
      title: `${display} | ImStarGG`,
      description: `${display} — 트로피 ${formatNumber(dto.trophies)}, 멤버 ${dto.members.length}/30. 브롤스타즈 클럽 통계.`,
      path: routes.club(tag),
      dynamicOg: true,
    });
  } catch {
    return buildMetadata({
      title: "클럽을 찾을 수 없음 | ImStarGG",
      description: "요청하신 클럽을 찾을 수 없습니다.",
      path: routes.club(tag),
      noindex: true,
    });
  }
}

export default async function ClubPage({ params }: Params) {
  const { tag } = await params;
  const [clubResult, renewalResult] = await Promise.allSettled([
    loadClub(tag),
    renewalApi.get("club", tag, { next: { revalidate: 0 } }),
  ]);

  if (clubResult.status === "rejected") {
    if (clubResult.reason instanceof NotFoundError) {
      return (
        <>
          <SiteHeader current="none" variant="root" />
          <NotFoundView kind="club" tag={normalizeTag(tag)} />
        </>
      );
    }
    throw clubResult.reason;
  }

  // 404 는 api 가 null 로 돌려준다. 그 밖의 실패도 null — 클라이언트가 다시 조회한다.
  const renewal = renewalResult.status === "fulfilled" ? renewalResult.value : null;

  const club = toClub(clubResult.value);
  return (
    <>
    <SiteHeader current="ranking" variant="sub" title={club.name} />
    <ClubContent
      tag={normalizeTag(tag)}
      initialClub={club}
      initialRenewal={renewal}
    />
    </>
  );
}

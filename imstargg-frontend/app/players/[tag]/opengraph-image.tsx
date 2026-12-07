import { playerApi } from "@/domains/player/api";
import { formatNumber } from "@/lib/format";
import { isNotFound } from "@/lib/http/errors";
import { normalizeTag } from "@/lib/tag";
import { OG_CONTENT_TYPE, OG_SIZE, renderOgCard } from "@/web/og/renderOgCard";

export const alt = "ImStarGG 플레이어 카드";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

type Props = { params: Promise<{ tag: string }> };

/** 플레이어 동적 OG(두 탭 공통, layout 자리). 데이터는 여기서 받고 렌더러에는 글자만 넘긴다. */
export default async function Image({ params }: Props) {
  const { tag } = await params;
  try {
    const dto = await playerApi.get(tag, { next: { revalidate: 60 } });
    return await renderOgCard({
      eyebrow: "PLAYER",
      name: dto.name,
      tag: dto.tag,
      stats: [
        { label: "트로피", value: formatNumber(dto.trophies) },
        { label: "클럽", value: dto.club?.name ?? "클럽 없음" },
      ],
    });
  } catch (e) {
    if (isNotFound(e)) {
      return renderOgCard({ eyebrow: "PLAYER", name: "플레이어 기록이 아직 없어요", tag: normalizeTag(tag), stats: [] });
    }
    throw e;
  }
}

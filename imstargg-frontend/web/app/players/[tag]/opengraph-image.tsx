import { displayName } from "@/domains/enums/displayName";
import { playerApi } from "@/domains/player/api";
import { formatNumber } from "@/lib/format";
import { isNotFound } from "@/lib/http/errors";
import { isValidTag } from "@/lib/tag";
import { OG_CONTENT_TYPE, OG_SIZE, renderOgCard } from "@/web/og/renderOgCard";
import { playerOgFallbackText } from "./_lib/playerOgText";

export const alt = "ImStarGG 플레이어 카드";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

type Props = { params: Promise<{ tag: string }> };

/** 플레이어 동적 OG(두 탭 공통, layout 자리). 데이터는 여기서 받고 렌더러에는 글자만 넘긴다. */
export default async function Image({ params }: Props) {
  const { tag } = await params;
  // 게임 태그 꼴이 아니면 부르지 않는다(백엔드는 영숫자 밖 문자에 500): 쪽과 같은 '게임에 없는 태그' 카드.
  if (!isValidTag(tag)) {
    return renderOgCard({ eyebrow: "PLAYER", ...playerOgFallbackText(tag), stats: [] });
  }
  try {
    const dto = await playerApi.get(tag, { next: { revalidate: 60 } });
    return await renderOgCard({
      eyebrow: "PLAYER",
      name: displayName(dto.name, dto.tag),
      tag: dto.tag,
      stats: [
        { label: "트로피", value: formatNumber(dto.trophies) },
        { label: "클럽", value: dto.club ? displayName(dto.club.name, dto.club.tag) : "클럽 없음" },
      ],
    });
  } catch (e) {
    if (isNotFound(e)) {
      return renderOgCard({ eyebrow: "PLAYER", ...playerOgFallbackText(tag), stats: [] });
    }
    throw e;
  }
}

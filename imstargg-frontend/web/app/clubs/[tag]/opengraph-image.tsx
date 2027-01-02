import { clubApi } from "@/domains/club/api";
import { CLUB_MAX_MEMBERS } from "@/domains/club/members";
import { displayName } from "@/domains/enums/displayName";
import { formatNumber } from "@/lib/format";
import { isNotFound } from "@/lib/http/errors";
import { isValidTag } from "@/lib/tag";
import { OG_CONTENT_TYPE, OG_SIZE, renderOgCard } from "@/web/og/renderOgCard";
import { clubOgFallbackText } from "./_lib/clubOgText";

export const alt = "ImStarGG 클럽 카드";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

type Props = { params: Promise<{ tag: string }> };

/** 클럽 동적 OG. 데이터는 여기서 받고 렌더러에는 글자만 넘긴다. 없는 클럽은 없음 화면 제목이다. */
export default async function Image({ params }: Props) {
  const { tag } = await params;
  // 게임 태그 꼴이 아니면 부르지 않는다(백엔드는 영숫자 밖 문자에 500): 쪽과 같은 '게임에 없는 태그' 카드.
  if (!isValidTag(tag)) {
    return renderOgCard({ eyebrow: "CLUB", ...clubOgFallbackText(tag), stats: [] });
  }
  try {
    const dto = await clubApi.get(tag, { next: { revalidate: 60 } });
    return await renderOgCard({
      eyebrow: "CLUB",
      name: displayName(dto.name, dto.tag),
      tag: dto.tag,
      stats: [
        { label: "트로피", value: formatNumber(dto.trophies) },
        { label: "멤버", value: `${dto.members.length}/${CLUB_MAX_MEMBERS}` },
      ],
    });
  } catch (e) {
    if (isNotFound(e)) {
      return renderOgCard({ eyebrow: "CLUB", ...clubOgFallbackText(tag), stats: [] });
    }
    throw e;
  }
}

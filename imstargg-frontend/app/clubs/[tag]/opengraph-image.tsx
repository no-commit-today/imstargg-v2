import { clubApi } from "@/api/endpoints/club";
import { formatNumber } from "@/lib/format";
import { NotFoundError } from "@/lib/http/errors";
import { OG_CONTENT_TYPE, OG_SIZE, renderOgCard } from "@/web/og/renderOgCard";

export const alt = "ImStarGG 클럽 카드";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

type Props = { params: Promise<{ tag: string }> };

export default async function Image({ params }: Props) {
  const { tag } = await params;
  try {
    const dto = await clubApi.get(tag, { next: { revalidate: 60 } });
    return await renderOgCard({
      eyebrow: "CLUB",
      name: dto.name,
      tag: dto.tag,
      stats: [
        { label: "트로피", value: formatNumber(dto.trophies) },
        { label: "멤버", value: `${dto.members.length}/30` },
      ],
    });
  } catch (e) {
    if (e instanceof NotFoundError) {
      return renderOgCard({ eyebrow: "CLUB", name: "클럽을 찾을 수 없음", tag, stats: [] });
    }
    throw e;
  }
}

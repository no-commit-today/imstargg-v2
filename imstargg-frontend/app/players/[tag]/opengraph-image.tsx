import { playerApi } from "@/api/endpoints/player";
import { formatNumber } from "@/lib/format";
import { NotFoundError } from "@/lib/http/errors";
import { OG_CONTENT_TYPE, OG_SIZE, renderOgCard } from "@/web/og/renderOgCard";

export const alt = "ImStarGG 플레이어 카드";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

type Props = { params: Promise<{ tag: string }> };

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
    if (e instanceof NotFoundError) {
      return renderOgCard({ eyebrow: "PLAYER", name: "플레이어를 찾을 수 없음", tag, stats: [] });
    }
    throw e;
  }
}

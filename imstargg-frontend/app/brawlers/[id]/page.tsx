import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { brawlerApi } from "@/domains/brawler/api";
import { RARITY_LABEL_KO, ROLE_LABEL_KO } from "@/domains/brawler/labels";
import { toBrawler } from "@/domains/brawler/model";
import { CACHE_SECONDS } from "@/lib/cache";
import { isNotFound } from "@/lib/http/errors";
import { routes } from "@/lib/routes";
import { SiteHeader } from "@/shell/SiteHeader";
import { buildMetadata } from "@/web/seo";
import { BrawlerScreen } from "./_components/BrawlerScreen";
import { loadBrawlerPage } from "./_lib/loadBrawlerPage";

type Params = { params: Promise<{ id: string }> };

/**
 * ISR 60초, 첫 요청 때 만든다(설계 5절): 빌드는 상세 쪽을 미리 그리지 않아 운영 API 를 몰아 부르지 않는다.
 * 주소의 조건(event · tier · patch · trophy)은 서버에서 읽지 않고 클라이언트가 읽는다.
 */
export const revalidate = 60;
export const dynamicParams = true;

export async function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  const path = routes.brawler(id);
  const missing = () =>
    buildMetadata({ title: "브롤러를 찾을 수 없어요 | ImStarGG", description: "없는 브롤러예요.", path, noindex: true });
  if (!/^\d+$/.test(id)) return missing();
  try {
    const brawler = toBrawler((await brawlerApi.get(id, { next: { revalidate: CACHE_SECONDS.HOUR } })).brawler);
    return buildMetadata({
      title: `${brawler.name} | ImStarGG`,
      description: `${brawler.name}(${ROLE_LABEL_KO[brawler.role]} · ${RARITY_LABEL_KO[brawler.rarity]})의 티어 · 승률 · 픽률, 상대하기 어려운 브롤러와 잘 맞는 조합, 빌드 보유율.`,
      path,
      image: brawler.portraitImageUrl ?? undefined,
    });
  } catch (e) {
    if (isNotFound(e)) return missing();
    throw e;
  }
}

/** 내용 폭: 1024 미만 거터 16 · 768 이상 최대 720 가운데, 1024 이상 거터 24 · 최대 1280. */
const CONTENT = "mx-auto w-full px-16 md:max-w-(--content-max-mobile) lg:max-w-(--content-max) lg:px-24";

/** 브롤러 상세(보드 BrawlerDesktop · BrawlerMobile). 기본 조건의 머리 지표 · 상성 · 조합 표가 첫 HTML 에 들어간다. */
export default async function Page({ params }: Params) {
  const { id } = await params;
  const data = await loadBrawlerPage(id);
  if (!data) notFound();
  return (
    <>
      <SiteHeader current="brawlers" variant="sub" title={data.brawler.name} />
      <main className={`${CONTENT} flex flex-1 flex-col gap-24 pt-16 pb-32 lg:pt-24 lg:pb-48`}>
        <BrawlerScreen {...data} />
      </main>
    </>
  );
}

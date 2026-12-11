import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { routes } from "@/lib/routes";
import { SiteHeader } from "@/shell/SiteHeader";
import { breadcrumbJsonLd, buildMetadata } from "@/web/seo";
import { JsonLd } from "@/web/JsonLd";
import { BrawlerScreen } from "./_components/BrawlerScreen";
import { brawlerMetadataDescription, brawlerMetadataTitle } from "./_lib/brawlerMetadata";
import { heroMetrics } from "./_lib/heroView";
import { loadBrawlerPage } from "./_lib/loadBrawlerPage";
import { PAGE_CONTENT } from "@/shell/pageContent";

type Params = { params: Promise<{ id: string }> };

/**
 * ISR 60초, 첫 요청 때 만든다(설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 5절): 빌드는 상세 쪽을 미리 그리지 않아 운영 API 를 몰아 부르지 않는다.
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
  // 쪽과 같은 로더 · 같은 주소 · 같은 캐시 옵션이라 요청은 한 번씩만 간다(Next fetch 메모). 설명에 머리 지표를 넣으려고 통계까지 받는다.
  const data = await loadBrawlerPage(id);
  if (!data) {
    return buildMetadata({ title: "브롤러를 찾을 수 없어요 | ImStarGG", description: "없는 브롤러예요.", path, noindex: true });
  }
  const { brawler, stats } = data;
  return buildMetadata({
    title: brawlerMetadataTitle(brawler),
    description: brawlerMetadataDescription(brawler, stats ? heroMetrics(stats, brawler.id) : null),
    path,
    image: brawler.portraitImageUrl ?? undefined,
  });
}

/** 브롤러 상세(보드 BrawlerDesktop · BrawlerMobile). 기본 조건의 머리 지표 · 상성 · 조합 표가 첫 HTML 에 들어간다. */
export default async function Page({ params }: Params) {
  const { id } = await params;
  const data = await loadBrawlerPage(id);
  if (!data) notFound();
  return (
    <>
      <JsonLd
        data={breadcrumbJsonLd([
          { name: "브롤러", path: routes.brawlers() },
          { name: data.brawler.name, path: routes.brawler(id) },
        ])}
      />
      <SiteHeader current="brawlers" variant="sub" title={data.brawler.name} />
      <main className={`${PAGE_CONTENT} flex flex-1 flex-col gap-24 pt-16 pb-32 lg:pt-24 lg:pb-48`}>
        <BrawlerScreen {...data} />
      </main>
    </>
  );
}

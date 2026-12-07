import type { Metadata } from "next";
import clsx from "clsx";
import { CircleQuestionMark } from "lucide-react";
import { SearchPageSlot } from "@/features/search/HeaderSearchField";
import { TagGuideDialog } from "@/features/tag-guide/TagGuideDialog";
import { routes } from "@/lib/routes";
import { SiteHeader } from "@/shell/SiteHeader";
import { buildMetadata } from "@/web/seo";
import { SearchScreen } from "./_components/SearchScreen";
import { loadSearchPage, searchQueryOf } from "./_lib/loadSearchPage";
import { searchHeading } from "./_lib/searchRows";

type Props = { searchParams: Promise<{ q?: string | string[] }> };

/** 제목에 넣는 검색어의 최대 글자 수. 넘으면 자르고 말줄임을 붙인다(h1 은 자르지 않는다). */
const TITLE_QUERY_MAX = 30;

/** 글자(코드 포인트) 단위로 잘라 이모지 · 겹낱자를 반으로 가르지 않는다. */
function titleQuery(q: string): string {
  const chars = Array.from(q);
  return chars.length > TITLE_QUERY_MAX ? `${chars.slice(0, TITLE_QUERY_MAX).join("")}…` : q;
}

/** 검색 결과는 색인하지 않는다(설계 8절). 긴 검색어는 제목에서만 자른다. */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const q = searchQueryOf((await searchParams).q);
  return buildMetadata({
    title: `${searchHeading(titleQuery(q))} | ImStarGG`,
    description: "브롤스타즈 플레이어 · 클럽 · 브롤러 · 맵을 한 번에 찾아요.",
    path: routes.search(),
    noindex: true,
  });
}

/** 내용 폭: 1024 미만 거터 16 · 768 이상 최대 720 가운데(l-main-mobile), 1024 이상 거터 24 · 최대 1280(l-main-desktop). */
const CONTENT = "mx-auto w-full px-16 md:max-w-(--content-max-mobile) lg:max-w-(--content-max) lg:px-24";

/**
 * 통합 검색(보드 SearchDesktop · SearchMobile). 요청 때 그리고 서버가 `searchParams.q` 를 읽는 유일한 주소다(설계 5절).
 * - 헤더는 검색 모양: 1024 미만은 뒤로 + 검색 칸(입력 전 최근 검색 · 다른 검색어의 미리보기는 본문 첫 자리 `SearchPageSlot` 에
 *   문서 흐름으로 깐다, 보드 `.l-recent-page` 처럼 거터까지 편다), 1024 이상은 헤더 칸에 q.
 * - 머리 줄: h1(1024 미만 isg-sr) + 태그 찾는 법(데스크탑은 제목 줄 끝, 1024 미만은 첫 묶음 위 오른쪽). q 가 없으면 1024 미만은
 *   최근 검색 화면이라 태그 찾는 법 줄을 숨긴다(보드 state recent).
 * - q 가 없으면 검색을 부르지 않는다. 광고는 없다.
 */
export default async function Page({ searchParams }: Props) {
  const q = searchQueryOf((await searchParams).q);
  const view = await loadSearchPage(q);
  return (
    <>
      <SiteHeader current="none" variant="search" query={q} />
      <main className={`${CONTENT} flex flex-1 flex-col gap-12 pt-8 pb-32 lg:gap-24 lg:pt-32 lg:pb-48`}>
        <SearchPageSlot className="-mx-16 -mt-8 empty:hidden" />
        <div className="contents lg:flex lg:items-center lg:justify-between lg:gap-8">
          {/* 끊기지 않는 긴 검색어도 칸 안에서 줄을 바꾼다. */}
          <h1 className="isg-sr title-1 [overflow-wrap:anywhere] lg:not-sr-only">{searchHeading(q)}</h1>
          <div className={clsx("flex justify-end", !q && "max-lg:hidden")}>
            <TagGuideDialog
              trigger={
                // 글자 버튼의 안쪽 여백만큼 내어 내용 끝선에 맞춘다(보드).
                <button className="isg-btn isg-btn--text -mr-12" type="button">
                  <CircleQuestionMark className="isg-icon" aria-hidden="true" />
                  태그 찾는 법
                </button>
              }
            />
          </div>
        </div>
        {view ? <SearchScreen key={view.query} view={view} /> : null}
      </main>
    </>
  );
}

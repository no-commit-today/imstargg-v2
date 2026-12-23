import type { Metadata } from "next";
import { SiteHeader } from "@/shell/SiteHeader";
import { ClubPage } from "./_components/ClubPage";
import { clubMetadata } from "./_lib/clubMetadata";
import { loadClubPage } from "./_lib/loadClubPage";

type Params = { params: Promise<{ tag: string }> };

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { tag } = await params;
  return clubMetadata(tag);
}

/**
 * 클럽 상세(보드 ClubDesktop · ClubMobile) · 없음 화면(PlayerNotFound* type=club). 요청 때 그린다: 클럽 · 갱신 상태가 `no-store` 라
 * 자연히 동적이다. loading.tsx 를 두지 않는다(먼저 흘린 200 뒤의 없음 화면이 soft 404 가 되지 않게, 첫 HTML 에 멤버 행이 든다).
 * 헤더는 보드값: 상세는 부모 메뉴(랭킹)를 켜고, 없음 화면은 켜진 메뉴가 없다.
 */
export default async function Page({ params }: Params) {
  const { tag } = await params;
  const page = await loadClubPage(tag);
  if (page.type === "missing") {
    return (
      <>
        <SiteHeader menu={null} />
        <main className="flex flex-1 flex-col">
          <ClubPage tag={tag} />
        </main>
      </>
    );
  }
  return (
    <>
      <SiteHeader menu="ranking" parent />
      <main className="flex flex-1 flex-col">
        <ClubPage tag={tag} />
      </main>
    </>
  );
}

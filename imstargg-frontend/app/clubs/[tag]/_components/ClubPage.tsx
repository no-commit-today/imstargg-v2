import { EntityNotFound } from "@/features/renewal/EntityNotFound";
import { TagGuideDialog } from "@/features/tag-guide/TagGuideDialog";
import { PAGE_CONTENT } from "@/shell/pageContent";
import { loadClubPage } from "../_lib/loadClubPage";
import { ClubScreen } from "./ClubScreen";
import { RecentClubUpdate } from "./RecentClubUpdate";

/**
 * 클럽 쪽 몸통(page 의 main 안). 클럽이 있으면 상세, 404 면 없음 화면(보드 PlayerNotFound* type=club, HTTP 200 — 불러오기를 할 수
 * 있는 쪽이다)이다. 없음 화면에는 광고가 없다. 같은 요청의 page · generateMetadata 와 로더(React cache)를 함께 쓴다.
 */
export async function ClubPage({ tag }: { tag: string }) {
  const page = await loadClubPage(tag);
  if (page.type === "missing") {
    return (
      <div className={`${PAGE_CONTENT} flex flex-1 flex-col pt-16 pb-32 lg:pt-32 lg:pb-48`}>
        <EntityNotFound type="club" tag={page.tag} initial={page.renewal} footer={<TagGuideDialog initialType="club" />} />
      </div>
    );
  }
  return (
    <ClubScreen club={page.club} renewal={page.renewal}>
      <RecentClubUpdate tag={page.tag} name={page.club.name} imageUrl={page.club.badgeImageUrl} />
    </ClubScreen>
  );
}

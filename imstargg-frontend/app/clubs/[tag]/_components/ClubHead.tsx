import Link from "next/link";
import { BrawlerAvatar } from "@/ds/components";
import type { RenewalResponse } from "@/domains/renewal/dto";
import { RenewalButton } from "@/features/renewal/RenewalButton";
import { TagCopyButton } from "@/features/tag-copy/TagCopyButton";
import { routes } from "@/lib/routes";
import type { ClubHeadView } from "../_lib/clubView";

/**
 * 경로(1024 이상)와 머리(보드 ClubDesktop 2·3 · ClubMobile 1·2). 플레이어 프로필 카드 꼴을 다시 쓴 조립이다(결정 기록 42장).
 * - 1024 이상: 카드 한 줄(배지 64 · 이름 · 태그 + 복사 + 유형 칩 · 소개 두 줄 · 갱신).
 * - 1024 미만: 카드 면 없이 배지 · 이름 줄 아래 갱신 줄. 소개는 쪽 끝의 접는 카드(ClubScreen)다.
 * 배지 · 이름 칸은 1024 이상에서 `contents` 로 풀려 갱신과 한 줄이 된다. 배지가 없거나 깨지면 고정 클럽 그림이다.
 */
export function ClubHead({ head, renewal }: { head: ClubHeadView; renewal: RenewalResponse | null }) {
  return (
    <div className="flex flex-col gap-16">
      <nav aria-label="경로" className="max-lg:hidden">
        <ol className="small m-0 flex list-none items-center gap-4 p-0 text-ink-2">
          <li>
            <Link href={routes.rankings()} className="text-ink-2">
              랭킹
            </Link>
          </li>
          <li aria-hidden="true">›</li>
          <li>
            <Link href={routes.clubRankings()} className="text-ink-2">
              클럽
            </Link>
          </li>
          <li aria-hidden="true">›</li>
          <li className="min-w-0 truncate">
            <span aria-current="page" className="text-ink">
              {head.name}
            </span>
          </li>
        </ol>
      </nav>
      <section
        className="isg-card flex flex-col gap-12 max-lg:rounded-none max-lg:bg-transparent lg:flex-row lg:items-center lg:gap-20 lg:px-24 lg:py-20"
        aria-labelledby="club-name"
      >
        <div className="flex flex-nowrap items-center gap-12 lg:contents">
          <BrawlerAvatar kind="club" size={64} name={head.name} imageUrl={head.badgeUrl} decorative />
          <div className="flex min-w-0 flex-col gap-4 lg:flex-1">
            <h1 id="club-name" className="m-0 truncate text-(length:--fs-name) leading-(--lh-name) font-bold tracking-[-0.02em]">
              {head.name}
            </h1>
            <div className="flex flex-wrap items-center gap-4 text-(length:--fs-small) leading-(--lh-small) text-ink-2 lg:gap-8">
              <span>{head.tag}</span>
              <TagCopyButton tag={head.tag} />
              {head.typeLabel ? (
                // 보드 `l-tag`: 카드 안은 --control-bg(fill), 1024 미만은 쪽 바탕 위라 fill-on-canvas(외부 검토 2026-12-06).
                <span className="caption inline-flex h-20 flex-none items-center rounded-6 bg-(--control-bg) px-8 text-ink-2 max-lg:bg-fill-on-canvas">
                  {head.typeLabel}
                </span>
              ) : null}
            </div>
            {head.description ? (
              <p className="m-0 line-clamp-2 text-(length:--fs-small) leading-(--lh-small) text-ink-2 max-lg:hidden">{head.description}</p>
            ) : null}
          </div>
        </div>
        <div className="flex-none">
          <RenewalButton kind="club" tag={head.tag} initial={renewal} />
        </div>
      </section>
    </div>
  );
}

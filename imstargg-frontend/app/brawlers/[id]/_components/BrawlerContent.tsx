"use client";

import type { BrawlerInfo } from "@/domains/brawler/info";
import type { BrawlerWithItems } from "@/domains/brawler/model";
import type { ItemOwnership } from "@/domains/statistics/model";
import { useBrawler } from "@/domains/brawler/queries";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { BrawlerHero } from "./BrawlerHero";
import { BrawlerItems } from "./BrawlerItems";
import { BrawlerRankingTab } from "./BrawlerRankingTab";

type Props = {
  initialDetail: BrawlerWithItems;
  initialOwnership: ItemOwnership;
  info: BrawlerInfo | null;
};

export function BrawlerContent({ initialDetail, initialOwnership, info }: Props) {
  const { data: detail = initialDetail } = useBrawler(initialDetail.brawler.id, {
    initialData: initialDetail,
  });
  return (
    <section className="py-6 space-y-5">
      <BrawlerHero brawler={detail.brawler} info={info} />
      <Tabs defaultValue="overview" className="w-full">
        <TabsList
          variant="line"
          className="h-11 w-full justify-start gap-4 border-b border-[#D8DCE5] px-0"
        >
          <TabsTrigger
            value="overview"
            className="px-2 text-base font-semibold data-[state=active]:text-[#14161B]"
          >
            상세
          </TabsTrigger>
          <TabsTrigger
            value="ranking"
            className="px-2 text-base font-semibold data-[state=active]:text-[#14161B]"
          >
            랭킹
          </TabsTrigger>
        </TabsList>
        <TabsContent value="overview">
          <BrawlerItems
            items={detail.items}
            brawlerId={detail.brawler.id}
            initialOwnership={initialOwnership}
            info={info}
          />
        </TabsContent>
        <TabsContent value="ranking">
          <BrawlerRankingTab brawlerId={detail.brawler.id} />
        </TabsContent>
      </Tabs>
    </section>
  );
}

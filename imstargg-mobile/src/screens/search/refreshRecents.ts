import type { QueryClient } from "@tanstack/react-query";
import { brawlerQueries } from "@/domains/brawler/queries";
import { eventQueries } from "@/domains/event/queries";
import { recentOf, type RecentInput } from "@/features/search/recentOf";
import type { RecentEntry } from "@/lib/recentEntry";
import { deleteRecent, updateRecent } from "~/platform/recents";
import { clubProfile } from "~/queries/club";
import { playerProfile } from "~/queries/player";
import { whenNotFound } from "~/queries/whenNotFound";

/** 지금의 값. 없어졌으면 null 이다. */
function fetchCurrent(client: QueryClient, { type, key }: RecentEntry): Promise<RecentInput | null> {
  switch (type) {
    case "player":
      return client.fetchQuery(playerProfile(key)).then((player) => player && recentOf.player(player));
    case "club":
      return client.fetchQuery(clubProfile(key)).then((club) => club && recentOf.club(club));
    case "event":
      return client.fetchQuery(eventQueries.detail(key)).then(recentOf.event).catch(whenNotFound(null));
    case "brawler":
      // 목록 하나를 함께 쓴다. 브롤러마다 불러도 요청은 한 번이다
      return client.fetchQuery(brawlerQueries.list()).then((brawlers) => {
        const brawler = brawlers.find(({ id }) => String(id) === key);
        return brawler ? recentOf.brawler(brawler) : null;
      });
  }
}

/** 저장한 이름과 그림을 지금의 값으로 고친다. 없어진 것은 지우고, 받지 못한 것은 둔다. */
export function refreshRecents(client: QueryClient, entries: readonly RecentEntry[]): void {
  for (const entry of entries) {
    fetchCurrent(client, entry).then(
      (current) => {
        if (!current) return deleteRecent(entry.type, entry.key);
        const { name, imageUrl, sub } = current;
        if (name !== entry.name || imageUrl !== entry.imageUrl || sub !== entry.sub) updateRecent(entry.type, entry.key, { name, imageUrl, sub });
      },
      () => undefined,
    );
  }
}

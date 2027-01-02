import clubs from "@fixtures/clubs.json";
import players from "@fixtures/players.json";
import { renderHook } from "@testing-library/react-native";
import type { ClubResponse } from "@/domains/club/dto";
import { toClub } from "@/domains/club/model";
import type { PlayerResponse } from "@/domains/player/dto";
import { toPlayer } from "@/domains/player/model";
import { recentOf } from "@/features/search/recentOf";
import { clearRecents, getRecents } from "~/platform/recents";
import { useRecentEntry } from "./useRecentEntry";

const TAG = "#2PP";
const PLAYER = { ...toPlayer(players.content[0] as PlayerResponse), tag: TAG };
const CLUB = { ...toClub(clubs.content[0] as ClubResponse), tag: TAG };

beforeEach(() => clearRecents());

test("플레이어를 불러오다 태그가 같은 클럽을 열어도 클럽은 남지 않고, 플레이어는 끝나면 남는다", async () => {
  const waiting = await renderHook(() => useRecentEntry("player", TAG, null, recentOf.player));
  waiting.result.current();
  await renderHook(() => useRecentEntry("club", TAG, CLUB, recentOf.club));
  expect(getRecents()).toEqual([]);
  await renderHook(() => useRecentEntry("player", TAG, PLAYER, recentOf.player));
  expect(getRecents()).toMatchObject([{ type: "player", key: TAG, name: PLAYER.name }]);
});

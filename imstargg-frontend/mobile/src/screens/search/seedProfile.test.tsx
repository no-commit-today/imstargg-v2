import type { QueryClient } from "@tanstack/react-query";
import { clubQueries } from "@/domains/club/queries";
import type { ClubResponse } from "@/domains/club/dto";
import { toClub } from "@/domains/club/model";
import type { BattleEventResponse } from "@/domains/event/dto";
import { toBattleEvent } from "@/domains/event/model";
import { eventQueries } from "@/domains/event/queries";
import type { PlayerResponse } from "@/domains/player/dto";
import { toPlayer } from "@/domains/player/model";
import { playerQueries } from "@/domains/player/queries";
import { createQueryClient } from "~/platform/queryClient";
import { clubProfile } from "~/queries/club";
import { eventDetail } from "~/queries/event";
import { playerProfile } from "~/queries/player";
import { COLT } from "../../../tests/setup/replies";
import { seedProfile } from "./seedProfile";

const player = toPlayer(COLT.player as PlayerResponse);
const club = toClub(COLT.club as ClubResponse);
const event = toBattleEvent(COLT.event as BattleEventResponse);
const PLAYER_KEY = playerProfile(player.tag).queryKey;
/** 검색을 받은 시각. */
const RECEIVED_AT = 1_000_000;

let client: QueryClient;
const from = playerQueries.searchPreview("콜트").queryKey;
beforeEach(() => {
  client = createQueryClient();
  client.setQueryData(from, { content: [player], hasNext: false }, { updatedAt: RECEIVED_AT });
});
afterEach(() => client.clear());

test("검색을 받은 시각으로 넣는다", () => {
  seedProfile(client, { type: "player", value: player }, from);
  expect(client.getQueryState(PLAYER_KEY)).toMatchObject({ data: player, dataUpdatedAt: RECEIVED_AT, status: "success" });

  const key = clubQueries.search("콜트").queryKey;
  client.setQueryData(key, { pages: [{ content: [club], hasNext: false }], pageParams: [0] }, { updatedAt: RECEIVED_AT + 1 });
  seedProfile(client, { type: "club", value: club }, key);
  expect(client.getQueryState(clubProfile(club.tag).queryKey)).toMatchObject({ data: club, dataUpdatedAt: RECEIVED_AT + 1 });

  const events = eventQueries.search("콜트").queryKey;
  client.setQueryData(events, [event], { updatedAt: RECEIVED_AT + 2 });
  seedProfile(client, { type: "event", value: event }, events);
  expect(client.getQueryState(eventDetail(event.id).queryKey)).toMatchObject({ data: event, dataUpdatedAt: RECEIVED_AT + 2 });
});

test("더 새것인 상세는 덮지 않는다", () => {
  const newer = { ...player, name: "새 이름" };
  for (const updatedAt of [RECEIVED_AT, RECEIVED_AT + 1]) {
    client.setQueryData(PLAYER_KEY, newer, { updatedAt });
    seedProfile(client, { type: "player", value: player }, from);
    expect(client.getQueryState(PLAYER_KEY)).toMatchObject({ data: newer, dataUpdatedAt: updatedAt });
  }
  client.setQueryData(PLAYER_KEY, newer, { updatedAt: RECEIVED_AT - 1 });
  seedProfile(client, { type: "player", value: player }, from);
  expect(client.getQueryData(PLAYER_KEY)).toEqual(player);
});

test("없음으로 남은 플레이어도 찾았으면 바뀐다", () => {
  client.setQueryData(PLAYER_KEY, null, { updatedAt: RECEIVED_AT - 1 });
  seedProfile(client, { type: "player", value: player }, from);
  expect(client.getQueryData(PLAYER_KEY)).toEqual(player);
});

test("받은 시각을 모르면 넣지 않는다", () => {
  client.removeQueries({ queryKey: from });
  seedProfile(client, { type: "player", value: player }, from);
  expect(client.getQueryState(PLAYER_KEY)).toBeUndefined();
});

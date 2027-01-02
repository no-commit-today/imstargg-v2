import type { BattleEventResponse } from "@/domains/event/dto";
import type { BrawlerResponse } from "@/domains/brawler/dto";
import type { ClubResponse } from "@/domains/club/dto";
import type { PlayerResponse } from "@/domains/player/dto";
import { toBrawler } from "@/domains/brawler/model";
import { toClub } from "@/domains/club/model";
import { toBattleEvent } from "@/domains/event/model";
import { toPlayer } from "@/domains/player/model";
import { COLT } from "../../../tests/setup/replies";
import { brawlerLabel, clubLabel, eventLabel, loadLabel, playerLabel } from "./rowText";

const player = toPlayer(COLT.player as PlayerResponse);
const brawler = toBrawler(COLT.brawler as BrawlerResponse);
const event = toBattleEvent(COLT.event as BattleEventResponse);

test("줄마다 한 문장이고 가운뎃점은 읽지 않는다", () => {
  expect(playerLabel(player)).toBe("콜트장인, #VP2GQ0LYC, 마스터 II, 브롤 연구소, 트로피 42,096");
  expect(clubLabel(toClub(COLT.club as ClubResponse))).toBe("콜트 연구회, #2PQ9L8YV, 멤버 27/30, 트로피 812,440");
  expect(brawlerLabel({ brawler, tier: "S", winRate: 0.558 })).toBe("콜트, 대미지 딜러, 티어 S, 승률 55.8%");
  expect(eventLabel(event)).toBe("콜트 금고, 하이스트");
  expect(loadLabel("player", "#2PQ9L8YV")).toBe("#2PQ9L8YV 플레이어 불러오기");
  expect(loadLabel("club", "#2PQ9L8YV")).toBe("#2PQ9L8YV 클럽 불러오기");
});

test("랭크 · 클럽 · 티어가 없으면 그 말이 없다", () => {
  expect(playerLabel({ ...player, ranked: null, club: null, trophies: 0 })).toBe("콜트장인, #VP2GQ0LYC, 트로피 0");
  const unranked = { ...player.ranked!, current: { rank: null, elo: 0 } };
  expect(playerLabel({ ...player, ranked: unranked })).toBe("콜트장인, #VP2GQ0LYC, 브롤 연구소, 트로피 42,096");
  expect(brawlerLabel({ brawler, tier: null, winRate: null })).toBe("콜트, 대미지 딜러");
  expect(eventLabel({ ...event, mode: null })).toBe("콜트 금고");
});

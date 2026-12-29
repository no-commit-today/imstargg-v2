import type { ReactNode } from "react";
import { FlatList, View } from "react-native";
import type { BrawlerRarity } from "@/domains/brawler/dto";
import type { Brawler } from "@/domains/brawler/model";
import type { MatchupRow } from "@/domains/statistics/matchupRows";
import { enemyWinRateDescription, METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import { TableHead } from "~/ds/table/TableHead";
import { MatchupCard } from "~/screens/brawler/MatchupCard";
import { MatchupLine } from "~/screens/brawler/MatchupLine";
import { matchupColumns } from "~/screens/brawler/matchupView";
import { brawlerOf } from "./brawlerInfo";

const ignore = () => undefined;
const RETRY = { offline: false, failed: false, retrying: false, retry: ignore };

const fighter = (id: number, name: string, rarity: BrawlerRarity): Brawler => ({ ...brawlerOf(id, name, "DAMAGE_DEALER"), rarity });
const rowOf = (members: Brawler[], winRate: number, battleCount: number): MatchupRow => ({ key: members.map(({ id }) => id).join("-"), members, winRate, battleCount });

const FROG = fighter(16000111, "선더 프로그", "LEGENDARY");
const VINCE = fighter(16000110, "빈스", "MYTHIC");
const MELODIE = fighter(16000078, "멜로디", "MYTHIC");
const LOU = fighter(16000041, "루", "MYTHIC");

const ENEMIES: readonly MatchupRow[] = [
  rowOf([FROG], 0.277, 39_660),
  rowOf([VINCE], 0.329, 40_913),
  rowOf([fighter(16000069, "행크", "EPIC")], 0.355, 28_682),
  rowOf([LOU], 0.374, 86_838),
  rowOf([fighter(16000090, "올리", "MYTHIC")], 0.375, 18_850),
  rowOf([fighter(16000051, "애쉬", "EPIC")], 0.379, 19_109),
  rowOf([MELODIE], 0.39, 172_799),
  rowOf([fighter(16000062, "버스터", "MYTHIC")], 0.394, 15_481),
  rowOf([fighter(16000100, "지지", "MYTHIC")], 0.395, 30_475),
  rowOf([fighter(16000031, "미스터 P", "MYTHIC")], 0.397, 66_510),
];
const TRIOS: readonly MatchupRow[] = [
  rowOf([VINCE, FROG], 0.777, 367),
  rowOf([MELODIE, FROG], 0.73, 503),
  rowOf([fighter(16000050, "그리프", "EPIC"), FROG], 0.705, 493),
  rowOf([fighter(16000105, "스타 노바", "MYTHIC"), FROG], 0.697, 301),
  rowOf([MELODIE, fighter(16000107, "노리", "LEGENDARY")], 0.688, 1_536),
  rowOf([LOU, VINCE], 0.681, 303),
  // 초상 아래의 이름이 긴 둘
  rowOf([fighter(16000009, "다이너마이크", "SUPER_RARE"), fighter(16000010, "엘 프리모", "RARE")], 0.612, 1_234_567),
];

const ENEMY_COLUMNS = matchupColumns("상대", "승률", enemyWinRateDescription("콜트"));
const TRIO_COLUMNS = matchupColumns("팀원", "조합 승률", METRIC_DESCRIPTION.trioWinRate);

const Wide = ({ busy, children }: { busy?: boolean; children: ReactNode }) => <View aria-busy={busy} style={{ width: "100%" }}>{children}</View>;
const Enemy = ({ rows }: { rows: readonly MatchupRow[] | undefined }) => (
  <Wide busy={!rows}>
    <MatchupCard title="콜트에게 어려운 상대" dialogTitle="콜트에게 어려운 상대" columns={ENEMY_COLUMNS} rows={rows} busy={false} retry={RETRY} />
  </Wide>
);
const Trio = () => (
  <Wide>
    <MatchupCard title="함께하면 좋은 3인 조합" dialogTitle="콜트와 함께하면 좋은 3인 조합" columns={TRIO_COLUMNS} rows={TRIOS} busy={false} retry={RETRY} />
  </Wide>
);

export const MATCHUPS: Record<string, Record<string, ReactNode>> = {
  matchups: {
    enemy: <Enemy rows={ENEMIES} />,
    trio: <Trio />,
    waiting: <Enemy rows={undefined} />,
    insufficient: <Enemy rows={[]} />,
  },
  "matchup-dialog": { trio: <Trio /> },
};

const EnemyLine = ({ battleCount = ENEMIES[0]!.battleCount }: { battleCount?: number }) => <Wide><MatchupLine columns={ENEMY_COLUMNS} row={{ ...ENEMIES[0]!, battleCount }} /></Wide>;
export const ENEMY_TABLES = {
  "enemy-head": <Wide><TableHead columns={ENEMY_COLUMNS} /></Wide>,
  "enemy-row": <EnemyLine />,
  "enemy-seven-digits": <EnemyLine battleCount={1_234_567} />,
};

/** 대화상자에 담는 표. 머리는 밀리는 자리 밖에 두어 남긴다. */
export const ENEMY_TABLE = (
  <>
    <TableHead columns={ENEMY_COLUMNS} />
    <FlatList data={ENEMIES} keyExtractor={({ key }) => key} renderItem={({ item }) => <MatchupLine columns={ENEMY_COLUMNS} row={item} />} style={{ flexGrow: 0 }} />
  </>
);

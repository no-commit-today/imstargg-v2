import type { MatchupRow } from "@/domains/statistics/matchupRows";
import { formatNumber, formatPercent } from "@/lib/format";
import { LAST_BATTLES_WIDTH, RATE_WIDTH, type TableColumn } from "~/ds/table/columns";

export type MatchupColumn = "name" | "winRate" | "battles";

/** 상대나 조합의 표. `rate` 는 승률 열의 제목이고 `description` 은 누구의 승률인지다. */
export const matchupColumns = (subject: string, rate: string, description: string): readonly TableColumn<MatchupColumn>[] => [
  { key: "name", title: subject, width: "fill" },
  { key: "winRate", title: rate, width: RATE_WIDTH, description },
  { key: "battles", title: "전투", width: LAST_BATTLES_WIDTH },
];

/** 한 명인 줄을 읽는 문장. `rate` 는 승률 열의 제목이다. */
export const matchupLabel = ({ members, winRate, battleCount }: MatchupRow, rate: string): string =>
  `${members.map(({ name }) => name).join(", ")}, ${rate} ${formatPercent(winRate)}, 전투 ${formatNumber(battleCount)}`;

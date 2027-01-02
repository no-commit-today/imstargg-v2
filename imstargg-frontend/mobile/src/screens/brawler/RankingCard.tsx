import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useRouter } from "expo-router";
import { useCallback, useState, type ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import type { Brawler } from "@/domains/brawler/model";
import { COUNTRY_CODES, COUNTRY_LABELS, type Country } from "@/domains/ranking/country";
import type { BrawlerRanking } from "@/domains/ranking/model";
import { rankingQueries } from "@/domains/ranking/queries";
import { markListOpen } from "@/features/renewal/listOpen";
import { buildQuery } from "@/lib/http/client";
import { routes } from "@/lib/routes";
import { Button } from "~/ds/Button";
import { FoldCard } from "~/ds/Card";
import { useFontScale } from "~/ds/fontScale";
import { useDelayed } from "~/ds/motion";
import { Select } from "~/ds/Select";
import { Skeleton } from "~/ds/Skeleton";
import { StateView } from "~/ds/StateView";
import { NameCell } from "~/ds/table/cells";
import { TableHead } from "~/ds/table/TableHead";
import { TableRow } from "~/ds/table/TableRow";
import { motion, space } from "~/ds/tokens";
import { PLAYER_RANKING_COLUMNS, PlayerRankingRow } from "~/features/ranking-row/PlayerRankingRow";
import { useRetry } from "~/platform/useRetry";
import { CardFailure } from "./CardFailure";

const TOP = 5;
const COUNTRIES = COUNTRY_CODES.map((value) => ({ value, label: COUNTRY_LABELS[value] }));

/** 이 브롤러의 랭킹 다섯. 접혀 있고 펼칠 때 받는다. */
export function RankingCard({ brawler }: { brawler: Brawler }): ReactNode {
  // 접으면 안의 것이 사라진다. 고른 국가는 여기에 두어 다시 펴도 남는다
  const [country, setCountry] = useState<Country>("global");
  return (
    <FoldCard title={`${brawler.name} 랭킹 TOP ${TOP}`}>
      <TopRanking brawlerId={brawler.id} country={country} onCountryChange={setCountry} />
    </FoldCard>
  );
}

type TopRankingProps = { brawlerId: number; country: Country; onCountryChange: (next: Country) => void };

function TopRanking({ brawlerId, country, onCountryChange }: TopRankingProps) {
  const router = useRouter();
  const query = useQuery({ ...rankingQueries.brawlers(brawlerId, country), placeholderData: keepPreviousData });
  const ranking = useRetry(query);
  const busy = query.isPlaceholderData;
  const rows = ranking.data?.slice(0, TOP);
  const openPlayer = useCallback(
    (tag: string) => {
      markListOpen("player", tag);
      router.navigate(routes.player(tag));
    },
    [router],
  );
  let body: ReactNode;
  if (ranking.offline || ranking.failed) body = <CardFailure {...ranking} message="랭킹을 불러오지 못했어요" />;
  else if (!rows || (busy && rows.length === 0)) body = <WaitingRanking />;
  else if (rows.length === 0) body = <StateView type="empty" message="랭킹 기록이 없어요" />;
  else body = <TopRows rows={rows} busy={busy} onPress={openPlayer} />;
  const all = `${routes.brawlerRankings()}${buildQuery({ brawler: brawlerId, country: country === "global" ? null : country })}`;
  return <TopPanel country={country} onCountryChange={onCountryChange} onPressAll={() => router.navigate(all)}>{body}</TopPanel>;
}

type PanelProps = Pick<TopRankingProps, "country" | "onCountryChange"> & { onPressAll: () => void; children: ReactNode };

/** 국가와 전체 랭킹의 줄, 그 아래의 표. */
export function TopPanel({ country, onCountryChange, onPressAll, children }: PanelProps): ReactNode {
  return (
    <View style={styles.panel}>
      <View style={styles.bar}>
        <Select label="국가" value={country} options={COUNTRIES} onValueChange={onCountryChange} />
        <Button variant="text" role="link" onPress={onPressAll}>전체 랭킹</Button>
      </View>
      {children}
    </View>
  );
}

type RowsProps = { rows: readonly BrawlerRanking[]; /** 다른 국가를 받는 동안의 앞 줄. */ busy: boolean; onPress: (tag: string) => void };

export function TopRows({ rows, busy, onPress }: RowsProps): ReactNode {
  const dim = useDelayed(busy, motion["delay-busy"]);
  return (
    <View aria-busy={busy}>
      <TableHead columns={PLAYER_RANKING_COLUMNS} busy={busy} />
      {rows.map((row) => <PlayerRankingRow key={row.player.tag} ranking={row} dim={dim} onPress={onPress} />)}
    </View>
  );
}

/** 줄마다의 이름의 폭. */
const NAMES = [72, 90, 56, 84, 64];

function WaitingRanking() {
  const around = { paddingVertical: 3 * useFontScale() };
  return (
    <View testID="waiting-ranking" aria-busy>
      <TableHead columns={PLAYER_RANKING_COLUMNS} />
      {NAMES.map((maxWidth, i) => (
        <TableRow
          key={i}
          columns={PLAYER_RANKING_COLUMNS}
          cells={{
            rank: <Skeleton shape="avatar" width={24} height={24} corner={4} />,
            name: (
              <NameCell
                leading={<Skeleton shape="avatar" />}
                name={<View style={[around, { maxWidth }]}><Skeleton height={14} /></View>}
                sub={<View style={[around, { maxWidth: 64 }]}><Skeleton height={12} /></View>}
              />
            ),
            trophies: <Skeleton width={56} />,
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  panel: { gap: space[12] },
  bar: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: space[8] },
});

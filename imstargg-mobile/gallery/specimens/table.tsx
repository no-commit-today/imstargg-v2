import type { ReactNode } from "react";
import { FlatList, Pressable, View } from "react-native";
import { formatNumber } from "@/lib/format";
import { BrawlerAvatar, type Rarity } from "~/ds/BrawlerAvatar";
import { GameImage, type GameArtPath } from "~/ds/GameImage";
import { NameCell, NoValue, NumberCell } from "~/ds/table/cells";
import { LAST_BATTLES_WIDTH, RATE_AFTER_NUMBER_WIDTH, RATE_WIDTH, TROPHY_WIDTH, type TableColumn } from "~/ds/table/columns";
import { DetailList } from "~/ds/table/DetailList";
import { TableHead } from "~/ds/table/TableHead";
import { TableRow } from "~/ds/table/TableRow";
import { useExpandedRows } from "~/ds/table/useExpandedRows";
import { Text } from "~/ds/Text";
import { TierBadge } from "~/ds/TierBadge";
import { space } from "~/ds/tokens";

const CDN = "https://cdn.imstargg.com";
const ignore = () => undefined;

/** 표는 놓인 자리의 폭을 다 쓴다. */
const Wide = ({ busy, children }: { busy?: boolean; children: ReactNode }) => <View aria-busy={busy} style={{ width: "100%" }}>{children}</View>;

const Portrait = ({ id, name, rarity }: { id: number; name: string; rarity: Rarity }) => (
  <BrawlerAvatar decorative name={name} rarity={rarity} imageUrl={`${CDN}/brawler/portrait/${id}.webp`} />
);
const PlayerIcon = ({ id, name }: { id: number; name: string }) => (
  <BrawlerAvatar decorative type="player" name={name} imageUrl={`${CDN}/player/icon/${id}.png`} />
);

const DAMAGE = "/assets/icon_class_damage.svg";
const TANK = "/assets/icon_class_tank.svg";
/** 역할 그림. 높이 16 에 그림마다 폭이 조금 다르다. */
const Role = ({ src, opacity }: { src: GameArtPath; opacity?: number }) => <GameImage src={src} style={{ width: src === DAMAGE ? 17 : 16, height: 16, opacity }} />;

const BRAWLER_COLUMNS = [
  { key: "name", title: "브롤러", width: "fill" },
  { key: "tier", title: "티어", width: 44, align: "center", sortable: true },
  { key: "winRate", title: "승률", width: RATE_WIDTH, sortable: true },
  { key: "pickRate", title: "픽률", width: RATE_WIDTH, sortable: true },
  { key: "toggle", title: "", width: 44 },
] as const satisfies readonly TableColumn[];
const BY_TIER = { key: "tier", order: "descending" } as const;

const COUNTERS = [[16000002, "불"], [16000018, "대릴"], [16000010, "엘 프리모"]] as const;
const DETAIL = (
  <DetailList
    items={[
      { term: "밴률", description: "경쟁전에서 이 브롤러가 밴된 비율이에요.", value: "4.1%" },
      { term: "전투", value: "120,640" },
      {
        term: "상대하기 어려운 브롤러",
        full: true,
        value: (
          <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: space[16] }}>
            {COUNTERS.map(([id, name]) => (
              <Pressable key={id} role="link" hitSlop={2} onPress={ignore} style={{ flexDirection: "row", alignItems: "center", gap: space[4], minWidth: 44, height: 44 }}>
                <BrawlerAvatar decorative type="pin" size={24} name={name} imageUrl={`${CDN}/brawler/pin/${id}.webp`} />
                <Text type="caption" color="ink-2">{name}</Text>
              </Pressable>
            ))}
          </View>
        ),
      },
    ]}
  />
);

type Brawler = { id: number; name: string; rarity: Rarity; role: GameArtPath; winRate: string; pickRate: string };
const COLT: Brawler = { id: 16000001, name: "콜트", rarity: "rare", role: DAMAGE, winRate: "55.8%", pickRate: "9.4%" };
const EL_PRIMO: Brawler = { id: 16000010, name: "엘 프리모", rarity: "rare", role: TANK, winRate: "100.0%", pickRate: "0.1%" };

function Brawlers({ brawlers, last }: { brawlers: readonly Brawler[]; last?: boolean }) {
  const { isExpanded, toggle } = useExpandedRows();
  return brawlers.map(({ id, name, rarity, role, winRate, pickRate }, i) => (
    <TableRow
      key={id}
      columns={BRAWLER_COLUMNS}
      label={`${name}, 티어 S, 승률 ${winRate}, 픽률 ${pickRate}`}
      onPress={ignore}
      last={last && i === brawlers.length - 1}
      cells={{
        name: <NameCell leading={<Portrait id={id} name={name} rarity={rarity} />} name={name} sub={<Role src={role} />} />,
        tier: <TierBadge tier="S" />,
        winRate: <NumberCell strong>{winRate}</NumberCell>,
        pickRate: <NumberCell>{pickRate}</NumberCell>,
      }}
      expand={{ open: isExpanded(name), label: `${name} 더 보기`, onToggle: () => toggle(name), detail: DETAIL }}
    />
  ));
}

const OWNED_COLUMNS = [
  { key: "name", title: "브롤러", width: "fill", sortable: true },
  { key: "battles", title: "전투", width: RATE_WIDTH, sortable: true },
  { key: "winRate", title: "승률", width: RATE_AFTER_NUMBER_WIDTH, sortable: true },
  { key: "toggle", title: "", width: 44 },
] as const satisfies readonly TableColumn[];

type Owned = { id: number; name: string; role: GameArtPath; power: number; trophies: number; battles: number; winRate: string | null };
const OwnedBrawler = ({ id, name, role, power, trophies, battles, winRate }: Owned) => (
  <TableRow
    columns={OWNED_COLUMNS}
    label={`${name}, 파워 ${power}, 트로피 ${formatNumber(trophies)}, 전투 ${battles}, 승률 ${winRate ?? "기록 없음"}`}
    onPress={ignore}
    dim={battles === 0}
    cells={{
      name: (
        <NameCell
          leading={<Portrait id={id} name={name} rarity="rare" />}
          name={name}
          sub={
            <View style={{ flexDirection: "row", gap: space[4] }}>
              <Role src={role} opacity={battles === 0 ? 0.45 : 1} />
              <Text type="data" color="ink-3" lines={1} style={{ flexShrink: 1 }}>{`P${power}`}{` · ${formatNumber(trophies)}`}</Text>
            </View>
          }
        />
      ),
      battles: <NumberCell>{String(battles)}</NumberCell>,
      winRate: winRate ? <NumberCell strong>{winRate}</NumberCell> : <NoValue />,
    }}
    expand={{ open: false, label: `${name} 더 보기`, onToggle: ignore, detail: null }}
  />
);

export const RANKING_COLUMNS = [
  { key: "rank", title: "순위", width: 56, align: "center" },
  { key: "name", title: "플레이어", width: "fill" },
  { key: "trophies", title: "트로피", width: 92 },
] as const satisfies readonly TableColumn[];
const CLUB_RANKING_COLUMNS = [
  { key: "rank", title: "순위", width: 56, align: "center" },
  { key: "name", title: "클럽", width: "fill" },
  { key: "trophies", title: "트로피", width: TROPHY_WIDTH },
] as const satisfies readonly TableColumn[];

export const MEMBER_COLUMNS = [
  { key: "name", title: "멤버", width: "fill" },
  { key: "role", title: "역할", width: 64, align: "start", sortable: true },
  { key: "trophies", title: "트로피", width: 88, sortable: true },
] as const satisfies readonly TableColumn[];

const AVERAGE_RANK_COLUMNS = [
  { key: "name", title: "브롤러", width: "fill" },
  { key: "averageRank", title: "평균 순위", width: 80, sortable: true, description: "전투를 마친 순위의 평균이에요. 작을수록 좋아요." },
  { key: "battles", title: "전투", width: LAST_BATTLES_WIDTH, sortable: true },
] as const satisfies readonly TableColumn[];

const ENEMY_COLUMNS = [
  { key: "name", title: "상대", width: "fill" },
  { key: "winRate", title: "승률", width: RATE_WIDTH, description: "이 브롤러를 상대한 콜트의 승률이에요." },
  { key: "battles", title: "전투", width: LAST_BATTLES_WIDTH },
] as const satisfies readonly TableColumn[];

type Enemy = { id: number; name: string; rarity: Rarity; winRate: string; battles: string };
const THUNDER_FROG: Enemy = { id: 16000111, name: "선더 프로그", rarity: "legendary", winRate: "27.7%", battles: "39,660" };
const ENEMIES: readonly Enemy[] = [
  THUNDER_FROG,
  { id: 16000110, name: "빈스", rarity: "mythic", winRate: "32.9%", battles: "40,913" },
  { id: 16000069, name: "행크", rarity: "epic", winRate: "35.5%", battles: "28,682" },
  { id: 16000041, name: "루", rarity: "mythic", winRate: "37.4%", battles: "86,838" },
  { id: 16000090, name: "올리", rarity: "mythic", winRate: "37.5%", battles: "18,850" },
  { id: 16000051, name: "애쉬", rarity: "epic", winRate: "37.9%", battles: "19,109" },
  { id: 16000078, name: "멜로디", rarity: "mythic", winRate: "39.0%", battles: "172,799" },
  { id: 16000062, name: "버스터", rarity: "mythic", winRate: "39.4%", battles: "15,481" },
  { id: 16000100, name: "지지", rarity: "mythic", winRate: "39.5%", battles: "30,475" },
  { id: 16000031, name: "미스터 P", rarity: "mythic", winRate: "39.7%", battles: "66,510" },
];
const EnemyRow = ({ id, name, rarity, winRate, battles }: Enemy) => (
  <TableRow
    columns={ENEMY_COLUMNS}
    label={`${name}, 승률 ${winRate}, 전투 ${battles}`}
    onPress={ignore}
    cells={{
      name: <NameCell leading={<Portrait id={id} name={name} rarity={rarity} />} name={name} />,
      winRate: <NumberCell strong>{winRate}</NumberCell>,
      battles: <NumberCell>{battles}</NumberCell>,
    }}
  />
);

/** 대화상자에 담는 표. 머리는 밀리는 자리 밖에 두어 남긴다. */
export const ENEMY_TABLE = (
  <>
    <TableHead columns={ENEMY_COLUMNS} />
    <FlatList data={ENEMIES} keyExtractor={({ name }) => name} renderItem={({ item }) => <EnemyRow {...item} />} style={{ flexGrow: 0 }} />
  </>
);

export const TABLES = {
  "brawler-head": <Wide><TableHead columns={BRAWLER_COLUMNS} sort={BY_TIER} onSort={ignore} /></Wide>,
  "brawler-head-busy": <Wide busy><TableHead columns={BRAWLER_COLUMNS} sort={BY_TIER} onSort={ignore} busy /></Wide>,
  "brawler-row": <Wide><Brawlers brawlers={[COLT]} /></Wide>,
  "brawler-detail": <Wide><Brawlers brawlers={[COLT]} /></Wide>,
  brawlers: (
    <Wide>
      <TableHead columns={BRAWLER_COLUMNS} sort={BY_TIER} onSort={ignore} />
      <Brawlers brawlers={[COLT, EL_PRIMO]} last />
    </Wide>
  ),
  "owned-head": <Wide><TableHead columns={OWNED_COLUMNS} sort={{ key: "battles", order: "descending" }} onSort={ignore} /></Wide>,
  "owned-row": <Wide><OwnedBrawler id={16000001} name="콜트" role={DAMAGE} power={11} trophies={1248} battles={142} winRate="62.0%" /></Wide>,
  "owned-all-wins": <Wide><OwnedBrawler id={16000001} name="콜트" role={DAMAGE} power={11} trophies={1248} battles={3} winRate="100.0%" /></Wide>,
  "owned-dim": <Wide><OwnedBrawler id={16000002} name="불" role={TANK} power={10} trophies={918} battles={0} winRate={null} /></Wide>,
  "ranking-head": <Wide><TableHead columns={RANKING_COLUMNS} /></Wide>,
  "ranking-first": (
    <Wide>
      <TableRow
        columns={RANKING_COLUMNS}
        label="1위, Moonlight, 별빛 클럽, 트로피 98,412"
        onPress={ignore}
        cells={{
          rank: <TierBadge rank={1} />,
          name: <NameCell leading={<PlayerIcon id={28000624} name="Moonlight" />} name="Moonlight" sub="별빛 클럽" />,
          trophies: <NumberCell strong>98,412</NumberCell>,
        }}
      />
    </Wide>
  ),
  "ranking-fifth": (
    <Wide>
      <TableRow
        columns={RANKING_COLUMNS}
        label="5위, Nova, 별빛 클럽, 트로피 95,770"
        onPress={ignore}
        cells={{
          rank: <Text type="body-compact" color="ink-2">5</Text>,
          name: <NameCell leading={<PlayerIcon id={28000175} name="Nova" />} name="Nova" sub="별빛 클럽" />,
          trophies: <NumberCell strong>95,770</NumberCell>,
        }}
      />
    </Wide>
  ),
  "ranking-club": (
    <Wide>
      <TableRow
        columns={CLUB_RANKING_COLUMNS}
        label="5위, 브롤 연구소, 트로피 1,024,330"
        onPress={ignore}
        cells={{
          rank: <Text type="body-compact" color="ink-2">5</Text>,
          name: <NameCell leading={<BrawlerAvatar decorative type="club" name="브롤 연구소" imageUrl={`${CDN}/club/badge/8000021.png`} />} name="브롤 연구소" />,
          trophies: <NumberCell strong>1,024,330</NumberCell>,
        }}
      />
    </Wide>
  ),
  "member-head": <Wide><TableHead columns={MEMBER_COLUMNS} sort={{ key: "trophies", order: "descending" }} onSort={ignore} /></Wide>,
  "member-row": (
    <Wide>
      <TableRow
        columns={MEMBER_COLUMNS}
        label="별빛토끼, 부회장, 트로피 52,410"
        onPress={ignore}
        cells={{
          name: <NameCell leading={<PlayerIcon id={28000175} name="별빛토끼" />} name="별빛토끼" sub="#9QV2L8PYR" />,
          role: <Text type="body-compact" color="ink-2" lines={1}>부회장</Text>,
          trophies: <NumberCell>52,410</NumberCell>,
        }}
      />
    </Wide>
  ),
  "enemy-head": <Wide><TableHead columns={ENEMY_COLUMNS} /></Wide>,
  "enemy-row": <Wide><EnemyRow {...THUNDER_FROG} /></Wide>,
  "enemy-seven-digits": <Wide><EnemyRow {...THUNDER_FROG} battles="1,234,567" /></Wide>,
  "average-rank-head": <Wide><TableHead columns={AVERAGE_RANK_COLUMNS} sort={{ key: "averageRank", order: "ascending" }} onSort={ignore} /></Wide>,
} satisfies Record<string, ReactNode>;

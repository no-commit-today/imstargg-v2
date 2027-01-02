import type { ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import { fameLabel } from "@/domains/player/fameTierLabels";
import type { Player } from "@/domains/player/model";
import { toRankedRecord, type RankedRecordView } from "@/domains/player/rankedRecord";
import { METRIC_DESCRIPTION } from "@/domains/statistics/metricDescriptions";
import type { PlayerPercentile } from "@/domains/statistics/player";
import { formatNumber } from "@/lib/format";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { GameImage } from "~/ds/GameImage";
import { MetricDescription } from "~/ds/MetricDescription";
import { Skeleton } from "~/ds/Skeleton";
import { Text } from "~/ds/Text";
import { space } from "~/ds/tokens";
import { ProfileHero, ProfileRecord, WaitingLine, WaitingRecord } from "~/features/profile-hero/ProfileHero";
import { RenewalButton, RenewalStatus } from "~/features/renewal/RenewalButton";
import type { RenewalView } from "~/features/renewal/useRenewalView";
import { TagCopyButton } from "~/features/tag-copy/TagCopyButton";

type Props = {
  tag: string;
  /** 받는 중이면 undefined. */
  player: Player | undefined;
  /** 받는 중이면 undefined, 없으면 null. */
  percentile: Pick<PlayerPercentile, "trophy" | "ranked"> | null | undefined;
  renewal: RenewalView;
  onPressClub: (tag: string) => void;
};

/** 플레이어 화면의 머리. 둘째 칸은 경쟁전 → 명성 → 레벨 가운데 있는 것이다. */
export function PlayerHead({ tag, player, percentile, renewal, onPressClub }: Props): ReactNode {
  const ranked = player ? toRankedRecord(player.ranked) : null;
  const shared = {
    tag,
    button: <RenewalButton type="player" view={renewal} />,
    status: (align: "left" | "right") => <RenewalStatus type="player" view={renewal} align={align} />,
  };
  return (
    <View aria-busy={!player}>
      {player ? (
        <ProfileHero
          {...shared}
          face={<BrawlerAvatar decorative type="player" size={64} name={player.name} imageUrl={player.iconImageUrl} />}
          name={player.name}
          copy={<TagCopyButton tag={tag} />}
          records={[
            <ProfileRecord key="trophies" label="트로피" value={formatNumber(player.trophies)} image="/assets/icon_trophy.webp">
              {percentile === undefined ? <WaitingLine width={88} /> : null}
              {percentile?.trophy ? <PercentileText value={percentile.trophy} description={METRIC_DESCRIPTION.trophyPercentile} /> : null}
              <SmallLine texts={[`최고 ${formatNumber(player.highestTrophies)}`]} />
            </ProfileRecord>,
            ranked ? <RankedRecord key="ranked" ranked={ranked} percentile={percentile?.ranked ?? null} /> : <FameRecord key="fame" player={player} />,
          ]}
          lines={
            <>
              {ranked ? <LevelLine player={player} /> : null}
              <VictoryLine player={player} onPressClub={onPressClub} />
            </>
          }
        />
      ) : (
        <ProfileHero
          {...shared}
          face={<Skeleton shape="avatar" width={64} height={64} />}
          name={null}
          records={[<WaitingRecord key="trophies" label="트로피" lines={[88, 72]} />, <WaitingRecord key="other" lines={[88, 72]} />]}
          lines={
            <>
              <WaitingLine width={232} />
              <WaitingLine width={284} />
            </>
          }
        />
      )}
    </View>
  );
}

/** 지금 랭크와 점수, 시즌 최고와 역대 최고. */
function RankedRecord({ ranked: { label, rank, elo, best }, percentile }: { ranked: RankedRecordView; percentile: string | null }) {
  return (
    <ProfileRecord label={label} value={rank.name} image={rank.iconUrl} imageSize={20}>
      {percentile ? (
        <Joined items={[<Small key="elo">{elo}</Small>, <PercentileText key="percentile" value={percentile} description={METRIC_DESCRIPTION.rankedPercentile} />]} />
      ) : (
        <SmallLine texts={[elo]} />
      )}
      {best.length ? <SmallLine texts={best.map(({ rank: name }, i) => (i ? name : `최고 ${name}`))} /> : null}
    </ProfileRecord>
  );
}

/** 경쟁전 칸이 없을 때의 둘째 칸. 명성도 없으면 레벨이다. */
function FameRecord({ player: { fame, expLevel, totalPrestigeLevel } }: { player: Player }) {
  const level = formatNumber(expLevel);
  const prestige = `프레스티지 ${formatNumber(totalPrestigeLevel)}`;
  return fame ? (
    <ProfileRecord label="명성" value={fameLabel(fame).short} image={fame.tierImageUrl} aside={formatNumber(fame.fame)}>
      <SmallLine texts={[`레벨 ${level}`, prestige]} />
    </ProfileRecord>
  ) : (
    <ProfileRecord label="레벨" value={level}>
      <SmallLine texts={[prestige]} />
    </ProfileRecord>
  );
}

function LevelLine({ player: { fame, expLevel, totalPrestigeLevel } }: { player: Player }) {
  const counts: Count[] = [
    { label: "레벨", count: expLevel },
    { label: "프레스티지", count: totalPrestigeLevel },
    ...(fame ? [{ label: fameLabel(fame).label, count: fame.fame, image: fame.tierImageUrl }] : []),
  ];
  return <Joined gap={space[4]} label={readCounts(counts)} items={counts.map((count) => <Counted key={count.label} {...count} />)} />;
}

function VictoryLine({ player: { victories3vs3, victoriesSolo, victoriesDuo, club }, onPressClub }: { player: Player; onPressClub: (tag: string) => void }) {
  const team = { label: "3v3 승", count: victories3vs3 };
  const showdown = { label: "쇼다운 승", count: victoriesSolo + victoriesDuo };
  return (
    <View style={styles.counts}>
      <View accessible aria-label={readCounts([team, showdown])} style={styles.counts}>
        <Counted {...team} />
        <Dot />
        <Counted {...showdown} />
        {club ? <Dot /> : null}
      </View>
      {club ? (
        <Pressable role="link" aria-label={`클럽 ${club.name}`} onPress={() => onPressClub(club.tag)} hitSlop={CLUB_SLOP} style={styles.club}>
          {({ pressed }) => (
            <>
              <GameImage src="/assets/icon_club_league_masters.webp" style={styles.badge} />
              <Text type="caption" color={pressed ? "ink" : "ink-2"} lines={1} style={styles.clubName}>{club.name}</Text>
            </>
          )}
        </Pressable>
      ) : null}
    </View>
  );
}

type Count = { label: string; count: number; image?: string | null };
const readCounts = (counts: readonly Count[]) => counts.map(({ label, count }) => `${label} ${formatNumber(count)}`).join(", ");
const Counted = ({ label, count, image }: Count) => (
  <View style={styles.counts}>
    <GameImage src={image} style={styles.fame} />
    <Small>{label}</Small>
    <Text type="label">{formatNumber(count)}</Text>
  </View>
);

const Small = ({ children }: { children: string }) => <Text type="caption" color="ink-2">{children}</Text>;
const Dot = () => <Text type="caption" color="ink-2" aria-hidden>·</Text>;

/** 순위표 그림과 '상위 N%', 뜻을 띄우는 물음표. 값은 응답의 글자 그대로다("64.20" → 상위 64.20%). */
function PercentileText({ value, description }: { value: string; description: string }) {
  const metric = `상위 ${value}%`;
  return (
    // 물음표의 상자는 높이 44 라 다음 줄에 걸친다. 글과 한 묶음으로 두지 않으면 안드로이드는 다음 줄을 먼저 읽는다
    <View collapsable={false} style={styles.percentile}>
      <GameImage src="/assets/icon_leaderboards.png" style={styles.leaderboards} />
      <Small>{metric}</Small>
      <MetricDescription metric={metric} text={description} />
    </View>
  );
}

/** 12 크기에서 띄어쓰기의 폭. */
const WORD_GAP = 3;

/**
 * 가운뎃점으로 이은 작은 줄. 기기는 한국어를 낱말 가운데서 꺾으므로 조각마다 상자를 나눠 조각 사이에서만 꺾는다.
 * `label` 을 주면 한 문장으로 읽고, 아니면 안의 것을 따로 읽고 누른다.
 */
function Joined({ items, label, gap = WORD_GAP }: { items: readonly ReactNode[]; label?: string; gap?: number }) {
  return (
    <View accessible={!!label} aria-label={label} style={[styles.joined, { columnGap: gap }, !label && styles.above]}>
      {items.map((item, i) => (
        <View key={i} style={[styles.piece, { columnGap: gap }]}>
          {item}
          {i < items.length - 1 ? <Dot /> : null}
        </View>
      ))}
    </View>
  );
}

const SmallLine = ({ texts }: { texts: readonly string[] }) => <Joined label={texts.join(", ")} items={texts.map((text) => <Small key={text}>{text}</Small>)} />;

/** 아래는 탭의 누르는 자리 앞까지다. 모자란 높이는 위로 넓힌다. */
const CLUB_SLOP = { top: 18, bottom: 14 };

const styles = StyleSheet.create({
  joined: { flexDirection: "row", flexWrap: "wrap" },
  // 물음표는 다음 줄까지 닿는다. 폭을 다 쓰는 다음 줄이 덮으면 눌리지 않는다. 다음 줄을 못 누르게 하면 읽기 도구가 짚어도 읽지 않는다
  above: { zIndex: 1 },
  piece: { flexDirection: "row", alignItems: "center" },
  percentile: { zIndex: 1, flexDirection: "row", alignItems: "center" },
  // 숫자의 가운데에 맞춰 줄의 가운데보다 1 위다
  leaderboards: { top: -1, width: 12, height: 12, marginRight: space[2] },
  counts: { flexDirection: "row", alignItems: "center", gap: space[4] },
  fame: { width: 14, height: 14 },
  club: { flexDirection: "row", alignItems: "center", gap: space[4], flexShrink: 1, minWidth: 48 },
  badge: { width: 16, height: 16 },
  clubName: { flexShrink: 1 },
});

import type { ComponentProps, ReactNode } from "react";
import { View } from "react-native";
import type { Player } from "@/domains/player/model";
import type { RenewalType } from "@/domains/renewal/model";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { Chip } from "~/ds/Chip";
import { Skeleton } from "~/ds/Skeleton";
import { Text } from "~/ds/Text";
import { space } from "~/ds/tokens";
import { ProfileHero, ProfileRecord, WaitingLine, WaitingRecord } from "~/features/profile-hero/ProfileHero";
import { RenewalButton, RenewalStatus } from "~/features/renewal/RenewalButton";
import type { RenewalView } from "~/features/renewal/useRenewalView";
import { TagCopyButton } from "~/features/tag-copy/TagCopyButton";
import { PlayerHead } from "~/screens/player/PlayerHead";

const CDN = "https://cdn.imstargg.com";
const ignore = () => undefined;
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
/** 이레가 지나 날짜로 적는 시각. */
const LONG_AGO = "2026-10-03T00:00:00Z";
/** 시안에 없는 열 자 태그. */
const LONG_TAG = "#2QQQ0LQQ8U";

const viewOf = (state: RenewalView["state"], renewedAt: string | null, checked = false): RenewalView => ({ state, renewedAt, checked, renew: ignore });
const renewalOf = (type: RenewalType, view: RenewalView) => ({
  button: <RenewalButton type={type} view={view} />,
  status: (align: "left" | "right") => <RenewalStatus type={type} view={view} align={align} />,
});

/** 머리는 화면 끝까지 닿는다. */
const Bleed = ({ busy, children }: { busy?: boolean; children: ReactNode }) => (
  <View aria-busy={busy} style={{ alignSelf: "stretch", marginHorizontal: -space[16] }}>{children}</View>
);

const PlayerHero = ({ view, name = "HelloWorld", tag = "#88J8Q9RPV" }: { view: RenewalView; name?: string; tag?: string }) => (
  <Bleed>
    <ProfileHero
      face={<BrawlerAvatar decorative type="player" size={64} name={name} imageUrl={`${CDN}/player/icon/28000000.png`} />}
      name={name}
      tag={tag}
      copy={<TagCopyButton tag={tag} />}
      {...renewalOf("player", view)}
      records={[
        <ProfileRecord key="trophies" label="트로피" value="36,670" image="/assets/icon_trophy.webp"><Text type="caption" color="ink-2">최고 37,120</Text></ProfileRecord>,
        <ProfileRecord key="fame" label="명성" value="태양 II" aside="66,242" />,
      ]}
      lines={<Text type="caption" color="ink-2">3v3 승 18,452 · 쇼다운 승 3,522</Text>}
    />
  </Bleed>
);

const ClubHero = ({ view, tag = "#2YQ8L0CC" }: { view: RenewalView; tag?: string }) => (
  <Bleed>
    <ProfileHero
      face={<BrawlerAvatar decorative type="club" size={64} name="브롤 연구소" imageUrl={`${CDN}/club/badge/8000021.png`} />}
      name="브롤 연구소"
      tag={tag}
      copy={<TagCopyButton tag={tag} />}
      chip={<Chip>가입 신청 필요</Chip>}
      {...renewalOf("club", view)}
      records={[
        <ProfileRecord key="trophies" label="총 트로피" value="1,024,330" image="/assets/icon_trophy.webp" />,
        <ProfileRecord key="members" label="멤버" value="28/30"><Text type="caption" color="ink-2">빈자리 2</Text></ProfileRecord>,
        <ProfileRecord key="average" label="평균 트로피" value="36,583" />,
        <ProfileRecord key="required" label="필요 트로피" value="30,000" />,
      ]}
    />
  </Bleed>
);

const WAITING = viewOf("waiting", null);
const FACE = <Skeleton shape="avatar" width={64} height={64} />;

/** 플레이어와 클럽의 머리. 갱신의 상태마다 하나씩이다. */
export const PROFILE_HERO: Record<string, ReactNode> = {
  club: <ClubHero view={viewOf("ready", minutesAgo(10))} />,
  "club-waiting": (
    <Bleed busy>
      <ProfileHero
        face={FACE}
        name={null}
        tag="#2YQ8L0CC"
        chip={<Skeleton width={84} height={20} />}
        {...renewalOf("club", WAITING)}
        records={[
          <WaitingRecord key="trophies" label="총 트로피" lines={[]} />,
          <WaitingRecord key="members" label="멤버" lines={[48]} />,
          <WaitingRecord key="average" label="평균 트로피" lines={[]} />,
          <WaitingRecord key="required" label="필요 트로피" lines={[]} />,
        ]}
      />
    </Bleed>
  ),
  ready: <PlayerHero view={viewOf("ready", minutesAgo(3))} />,
  running: <PlayerHero view={viewOf("running", minutesAgo(3))} />,
  done: <PlayerHero view={viewOf("done", minutesAgo(0), true)} />,
  delayed: <PlayerHero view={viewOf("delayed", minutesAgo(3))} />,
  failed: <PlayerHero view={viewOf("failed", minutesAgo(3))} />,
  none: <PlayerHero view={viewOf("none", null)} />,
  unknown: <PlayerHero view={viewOf("unknown", null)} />,
  waiting: (
    <Bleed busy>
      <ProfileHero
        face={FACE}
        name={null}
        tag="#88J8Q9RPV"
        {...renewalOf("player", WAITING)}
        records={[<WaitingRecord key="trophies" label="트로피" lines={[88]} />, <WaitingRecord key="other" lines={[]} />]}
        lines={<WaitingLine width={232} />}
      />
    </Bleed>
  ),
  long: <PlayerHero name="가나다라마바사아자차카타" tag={LONG_TAG} view={viewOf("ready", LONG_AGO)} />,
  "club-long": <ClubHero tag={LONG_TAG} view={viewOf("failed", LONG_AGO)} />,
};

/** 명성의 그림은 시안의 폴더에 없어 플레이어 아이콘으로 대신한다. */
const FAME_IMAGE = `${CDN}/player/icon/28000000.png`;
const PLAYER: Player = {
  tag: "#88J8Q9RPV",
  name: "HelloWorld",
  nameColor: null,
  iconId: 28000000,
  iconImageUrl: `${CDN}/player/icon/28000000.png`,
  trophies: 36670,
  highestTrophies: 37120,
  expLevel: 212,
  expPoints: 0,
  victories3vs3: 18452,
  victoriesSolo: 1204,
  victoriesDuo: 2318,
  totalPrestigeLevel: 3,
  ranked: {
    seasonId: 51,
    current: { rank: "MASTERS_2", elo: 9250 },
    highestSeason: { rank: "MASTERS_3", elo: 9512 },
    highestAllTime: { rank: "PRO", elo: 11979 },
  },
  fame: { fame: 66242, tierName: "", tier: "SOLAR", tierLevel: 2, tierImageUrl: FAME_IMAGE },
  club: { tag: "#2YQ8L0CC", name: "브롤 연구소" },
};
const DIAMOND = { rank: "DIAMOND_3", elo: 4512 } as const;
const LONG_PLAYER: Player = {
  ...PLAYER,
  tag: LONG_TAG,
  name: "가나다라마바사아자차카타",
  trophies: 137670,
  highestTrophies: 141120,
  expLevel: 512,
  victories3vs3: 102345,
  victoriesSolo: 12040,
  victoriesDuo: 23180,
  totalPrestigeLevel: 128,
  ranked: { seasonId: 51, current: DIAMOND, highestSeason: DIAMOND, highestAllTime: DIAMOND },
  fame: { fame: 123456, tierName: "", tier: "STARR_FORCE", tierLevel: 3, tierImageUrl: FAME_IMAGE },
  club: { tag: "#2YQ8L0CC", name: "가나다라마바사아자차카타파하" },
};

const headOf = (player: Player | undefined, props: Partial<ComponentProps<typeof PlayerHead>> = {}) => (
  <PlayerHead
    tag={player?.tag ?? PLAYER.tag}
    player={player}
    percentile={{ trophy: "64.20", ranked: "0.35" }}
    renewal={viewOf("ready", minutesAgo(3))}
    onPressClub={ignore}
    {...props}
  />
);

/** 값을 채운 플레이어의 머리. */
export const PLAYER_HEAD: Record<string, ReactNode> = {
  found: <Bleed>{headOf(PLAYER)}</Bleed>,
  "no-percentile": <Bleed>{headOf(PLAYER, { percentile: null })}</Bleed>,
  "no-ranked": <Bleed>{headOf({ ...PLAYER, ranked: null })}</Bleed>,
  level: <Bleed>{headOf({ ...PLAYER, ranked: null, fame: null })}</Bleed>,
  waiting: <Bleed busy>{headOf(undefined, { percentile: undefined, renewal: WAITING })}</Bleed>,
  "percentile-waiting": <Bleed busy>{headOf(PLAYER, { percentile: undefined })}</Bleed>,
  long: <Bleed>{headOf(LONG_PLAYER, { percentile: { trophy: "100.00", ranked: "100.00" }, renewal: viewOf("ready", LONG_AGO) })}</Bleed>,
};

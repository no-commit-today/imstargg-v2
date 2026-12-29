import type { ComponentProps, ReactNode } from "react";
import { View } from "react-native";
import type { ClubMemberRole } from "@/domains/club/dto";
import type { Club } from "@/domains/club/model";
import type { Player } from "@/domains/player/model";
import type { RenewalType } from "@/domains/renewal/model";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { Skeleton } from "~/ds/Skeleton";
import { Text } from "~/ds/Text";
import { space } from "~/ds/tokens";
import { ProfileHero, ProfileRecord, WaitingLine, WaitingRecord } from "~/features/profile-hero/ProfileHero";
import { RenewalButton, RenewalStatus } from "~/features/renewal/RenewalButton";
import type { RenewalView } from "~/features/renewal/useRenewalView";
import { TagCopyButton } from "~/features/tag-copy/TagCopyButton";
import { ClubHead } from "~/screens/club/ClubHead";
import { PlayerHead } from "~/screens/player/PlayerHead";

const CDN = "https://cdn.imstargg.com";
const ignore = () => undefined;
export const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
/** 이레가 지나 날짜로 적는 시각. */
const LONG_AGO = "2026-10-03T00:00:00Z";
/** 시안에 없는 열 자 태그. */
const LONG_TAG = "#2QQQ0LQQ8U";

export const viewOf = (state: RenewalView["state"], renewedAt: string | null, checked = false): RenewalView => ({ state, renewedAt, checked, renew: ignore });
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

type Member = readonly [tag: string, name: string, role: ClubMemberRole, trophies: number, icon: number | null];
/** 시안의 열다섯과, 합이 총 트로피가 되게 지어낸 열셋. 긴 이름과 모르는 역할이 하나씩 있다. */
const MEMBERS: readonly Member[] = [
  ["#9QV2L8PYR", "별빛토끼", "VICE_PRESIDENT", 52_410, 28000175],
  ["#2LQ0YRG8C", "연구소장", "PRESIDENT", 48_920, 28001370],
  ["#8PJU2C9QL", "NightOwl", "SENIOR", 46_305, 28000139],
  ["#YC0R28LPJ", "하늘다람쥐", "VICE_PRESIDENT", 44_870, 28000982],
  ["#Q8L9YJ2VG", "ZeroCool", "SENIOR", 43_512, 28001079],
  ["#VP2GQ0LYC", "콜트장인", "MEMBER", 42_096, 28000020],
  ["#L9R8Q2PJU", "젬수집가", "SENIOR", 41_388, 28000635],
  ["#0GYP8LQ2R", "브롤학자", "MEMBER", 40_215, 28000023],
  ["#UQ9C2YL0P", "도토리", "MEMBER", 39_604, 28000010],
  ["#J2P8YVQLC", "Kairo", "SENIOR", 38_950, 28001238],
  ["#RL0Q9GY2U", "밤하늘", "MEMBER", 38_122, 28001239],
  ["#C8YQ2LJ9P", "파이퍼원툴", "MEMBER", 37_480, 28000210],
  ["#88J8Q9RPV", "HelloWorld", "SENIOR", 36_670, 28000000],
  ["#P9L2UQ0YG", "감자튀김", "MEMBER", 36_215, null],
  ["#G2Y8RQLP0", "Moonlit", "MEMBER", 35_940, 28000030],
  ["#YQ2J8LC0V", "가나다라마바사아자차카타", "MEMBER", 35_712, 28000244],
  ["#8LCQ0P2RJ", "초코우유", "UNKNOWN", 35_180, 28000402],
  ["#2VQ9YG8LU", "Pixel", "MEMBER", 33_920, 28000040],
  ["#JR8L0YQ2P", "바람개비", "MEMBER", 32_860, 28000518],
  ["#9C2UQP8LG", "구름빵", "MEMBER", 32_415, null],
  ["#QY0V8L2CR", "Comet", "MEMBER", 31_705, 28000624],
  ["#L2G8PJ9YQ", "호두과자", "MEMBER", 31_248, 28001076],
  ["#0RQ8CL2YU", "고슴도치", "MEMBER", 30_612, null],
  ["#U8Y2LQ9VP", "Ember", "MEMBER", 30_158, 28000175],
  ["#GP0L8RQ2J", "물수제비", "MEMBER", 29_140, null],
  ["#C9YQ8U2LV", "소나기", "MEMBER", 28_305, 28000010],
  ["#2QJ8LG0PY", "Willow", "MEMBER", 26_418, null],
  ["#VL8R2QY9C", "종이비행기", "MEMBER", 23_960, 28000023],
];
export const CLUB: Club = {
  tag: "#2YQ8L0CC",
  name: "브롤 연구소",
  description:
    "매일 저녁 9시 클럽 리그 함께 · 주간 클럽 퀘스트 참여 필수 · 3주 미접속 시 정리합니다 · 경쟁전 같이 할 분 환영, 디스코드 공지방에서 시간 맞춰요 · 신입은 첫 주 시니어가 함께 돌며 맵·조합을 알려 드립니다 · 비매너 채팅은 바로 내보냅니다",
  type: "INVITE_ONLY",
  badgeId: 8000021,
  badgeImageUrl: `${CDN}/club/badge/8000021.png`,
  requiredTrophies: 30_000,
  trophies: 1_024_330,
  members: MEMBERS.map(([tag, name, role, trophies, icon]) => ({
    tag,
    name,
    nameColor: null,
    role,
    trophies,
    iconId: icon ?? 0,
    iconImageUrl: icon === null ? null : `${CDN}/player/icon/${icon}.png`,
  })),
};

const WAITING = viewOf("waiting", null);

/** 플레이어와 클럽의 머리. 갱신의 상태마다 하나씩이다. */
export const PROFILE_HERO: Record<string, ReactNode> = {
  club: <Bleed><ClubHead tag={CLUB.tag} club={CLUB} renewal={viewOf("ready", minutesAgo(10))} /></Bleed>,
  "club-failed": <Bleed><ClubHead tag={CLUB.tag} club={CLUB} renewal={viewOf("failed", minutesAgo(10))} /></Bleed>,
  "club-waiting": <Bleed><ClubHead tag={CLUB.tag} club={undefined} renewal={WAITING} /></Bleed>,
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
        face={<Skeleton shape="avatar" width={64} height={64} />}
        name={null}
        tag="#88J8Q9RPV"
        {...renewalOf("player", WAITING)}
        records={[<WaitingRecord key="trophies" label="트로피" lines={[88]} />, <WaitingRecord key="other" lines={[]} />]}
        lines={<WaitingLine width={232} />}
      />
    </Bleed>
  ),
  long: <PlayerHero name="가나다라마바사아자차카타" tag={LONG_TAG} view={viewOf("ready", LONG_AGO)} />,
  "club-long": <Bleed><ClubHead tag={LONG_TAG} club={CLUB} renewal={viewOf("failed", LONG_AGO)} /></Bleed>,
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

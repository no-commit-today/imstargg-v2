import type { ClubRanking, PlayerRanking } from "@/domains/ranking/model";

const CDN = "https://cdn.imstargg.com";
const COUNT = 200;

const LETTERS = "0289CGJLPQRUVY";
/** 줄마다 다른 태그. 겹치면 앞 줄이 화면에 남는다. 열 자와 아홉 자가 번갈아 온다. */
const tagOf = (kind: string, i: number) => `#${kind}${LETTERS[Math.floor(i / 14)]}${LETTERS[i % 14]}${i % 2 ? "L8PQC" : "2YJ9"}`;

/** 변동의 null 은 신규다. */
type Player = readonly [name: string, club: string, trophies: number, rankChange: number | null, icon: number | null];
/** 시안의 스무 줄. */
const TOP_PLAYERS: readonly Player[] = [
  ["Moonlight", "별빛 클럽", 98_412, 0, 28000624],
  ["제로투", "새벽 브롤", 97_880, 2, 28001238],
  ["KR 하늘", "서울 스타즈", 97_215, -1, 28000982],
  ["브롤러킹", "새벽 브롤", 96_904, -1, 28000010],
  ["Nova", "별빛 클럽", 95_770, 0, 28000175],
  ["도토리", "한강 크루", 95_102, 3, 28000244],
  ["Lumi", "Team Nova KR", 94_688, 0, 28000023],
  ["은하수", "서울 스타즈", 94_120, -2, 28001079],
  ["Kairo", "새벽 브롤", 93_547, 1, 28000518],
  ["포도맛", "별빛 클럽", 93_011, -1, 28001239],
  ["파란불꽃", "한강 크루", 92_480, null, 28000635],
  ["Riven", "한강 크루", 91_936, 5, 28000210],
  ["고양이손", "새벽 브롤", 91_402, 0, 28000139],
  ["Haru", "서울 스타즈", 90_875, -3, 28001370],
  ["별똥별", "별빛 클럽", 90_310, 1, 28000030],
  ["Ace_K", "Team Nova KR", 89_764, -1, 28000040],
  ["모래시계", "", 89_205, 0, null],
  ["Sora", "서울 스타즈", 88_690, 2, 28000000],
  ["단팥빵", "새벽 브롤", 88_142, -2, 28000020],
  ["Blitz", "서울 스타즈", 87_598, 0, 28001238],
];
/** 나머지 줄에 돌려 쓰는 지어낸 이름. */
const NAMES = ["하루", "초코우유", "Pebble", "여름밤", "구름", "Marble 7", "솜사탕맛집"];

export const PLAYER_RANKINGS: readonly PlayerRanking[] = Array.from({ length: COUNT }, (_, i) => {
  const [name, clubName, trophies, rankChange, icon] = TOP_PLAYERS[i] ?? [NAMES[i % NAMES.length]!, "초록 언덕", 87_598 - (i - 19) * 211, 0, null];
  return {
    country: "global",
    rank: i + 1,
    player: { tag: tagOf("2P", i), name, nameColor: null, iconId: icon ?? 0, iconImageUrl: icon === null ? null : `${CDN}/player/icon/${icon}.png`, clubName },
    trophies,
    rankChange,
  };
});

const CLUBS = ["별빛 클럽", "새벽 브롤", "서울 스타즈", "한강 크루", "Team Nova KR", "초록 언덕"];
const BADGES = [8000021, 8000029, 8000023, 8000018];

/** 시안에 없는 클럽의 랭킹. 트로피는 일곱 자리다. */
export const CLUB_RANKINGS: readonly ClubRanking[] = Array.from({ length: COUNT }, (_, i) => {
  const badgeId = BADGES[i % BADGES.length]!;
  return {
    country: "global",
    tag: tagOf("9Q", i),
    name: CLUBS[i % CLUBS.length]!,
    badgeId,
    badgeImageUrl: `${CDN}/club/badge/${badgeId}.png`,
    trophies: 3_812_345 - i * 8_111,
    rank: i + 1,
    memberCount: 30 - (i % 3),
    rankChange: [0, 2, -1, null][i % 4]!,
  };
});

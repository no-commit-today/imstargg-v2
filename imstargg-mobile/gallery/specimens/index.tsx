import type { ReactNode } from "react";
import { View } from "react-native";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { Chip } from "~/ds/Chip";
import { Delta } from "~/ds/Delta";
import { GameText } from "~/ds/GameText";
import { Icon } from "~/ds/Icon";
import { ModeTile } from "~/ds/ModeTile";
import { Surface, type ColorName } from "~/ds/Surface";
import { Text, type TextType } from "~/ds/Text";
import { TierBadge } from "~/ds/TierBadge";
import { colors, space, surfaceColors, tierColors } from "~/ds/tokens";

/** 글자 묶음마다 시안의 색과 글. 게임 결 글자는 이 부품으로 그리지 않는다. */
const TEXTS: Record<Exclude<TextType, "game-name" | "game-mode">, readonly [color: ColorName, text: string]> = {
  "title-2": ["ink", "문제가 발생했어요"],
  "title-section": ["ink", "빌드"],
  "title-4": ["ink", "콜트"],
  "body-compact": ["ink-2", "인터넷에 연결되지 않았어요"],
  "body-compact-strong": ["ink", "트로피 1,000+"],
  data: ["ink-3", "브롤 하키 · 10시간 남음"],
  "data-strong": ["ink", "100.0%"],
  caption: ["ink-2", "대미지 딜러 · 희귀"],
  label: ["ink-2", "가젯"],
  badge: ["ink-2", "모"],
  "metric-md": ["ink", "46.2%"],
  "metric-xs": ["ink", "49.7%"],
  tab: ["ink-3", "브롤러"],
  "tab-strong": ["ink", "배틀"],
  field: ["ink", "콜트"],
  mark: ["ink", "60%"],
  "data-mark": ["ink", "#2PQ9L8YV"],
  prose: [
    "ink-2",
    "This content is not affiliated with, endorsed, sponsored, or specifically approved by Supercell and Supercell is not responsible for it.",
  ],
  "rank-delta": ["up", "▲2"],
  "home-win-rate": ["ink", "55.8%"],
  "win-rate-diff": ["up", "+5.7%p"],
  tier: ["ink", "S"],
  "badge-small": ["ink", "S"],
  "badge-large": ["ink-2", "콜"],
};

/** 그림 주소의 뒷부분은 시안의 그림 폴더(design-mockups/project/img)에 있는 파일이다. */
const PORTRAIT = "https://cdn.imstargg.com/brawler/portrait";
const COLT = `${PORTRAIT}/16000001.webp`;
const MODE_ICON = "https://cdn.imstargg.com/event/mode/icon";

/** 부품 → 상태 → 견본. 화면에서는 `<부품>/<상태>` 가 testID 다. 글과 값은 시안과 같게 둔다. */
export const SPECIMENS: Record<string, Record<string, ReactNode>> = {
  text: Object.fromEntries(
    Object.entries(TEXTS).map(([type, [color, text]]) => [type, <Text key={type} type={type as TextType} color={color}>{text}</Text>]),
  ),
  icon: {
    check: <Icon name="check" size={16} color={colors.ink} />,
    "chevron-down": <Icon name="chevron-down" size={16} color={colors["ink-2"]} />,
    "chevron-left": <Icon name="chevron-left" color={colors["header-ink"]} />,
    "chevrons-up-down": <Icon name="chevrons-up-down" size={14} color={colors["ink-3"]} />,
    "circle-alert": <Icon name="circle-alert" size={16} color={colors.down} />,
    "circle-question-mark": <Icon name="circle-question-mark" size={14} color={colors["ink-3"]} />,
    copy: <Icon name="copy" size={16} color={surfaceColors.profile["ink-2"]} />,
    "loader-circle": <Icon name="loader-circle" color={colors["on-ink"]} />,
    "refresh-cw": <Icon name="refresh-cw" color={surfaceColors.profile["on-ink"]} />,
    search: <Icon name="search" color={colors["ink-3"]} />,
    star: <Icon name="star" size={12} color={tierColors.S.ink} filled />,
    x: <Icon name="x" color={colors["ink-2"]} />,
  },
  "brawler-avatar": {
    starting: <BrawlerAvatar name="쉘리" rarity="starting" imageUrl={`${PORTRAIT}/16000000.webp`} />,
    rare: <BrawlerAvatar name="콜트" rarity="rare" imageUrl={COLT} />,
    "super-rare": <BrawlerAvatar name="틱" rarity="super-rare" imageUrl={`${PORTRAIT}/16000022.webp`} />,
    epic: <BrawlerAvatar name="팸" rarity="epic" imageUrl={`${PORTRAIT}/16000016.webp`} />,
    mythic: <BrawlerAvatar name="바이런" rarity="mythic" imageUrl={`${PORTRAIT}/16000042.webp`} />,
    legendary: <BrawlerAvatar name="선더 프로그" rarity="legendary" imageUrl={`${PORTRAIT}/16000111.webp`} />,
    ultra: <BrawlerAvatar name="카제" rarity="ultra" imageUrl={null} />,
    initial: <BrawlerAvatar name="콜트" rarity="rare" imageUrl={null} />,
    "24": <BrawlerAvatar name="콜트" rarity="rare" size={24} imageUrl={COLT} />,
    // 홈의 카드 셋이 380 을 사이 8 로 나눈 폭
    fill: <View style={{ width: (380 - space[8] * 2) / 3 }}><BrawlerAvatar name="콜트" rarity="rare" size="fill" imageUrl={COLT} /></View>,
    pin: <BrawlerAvatar name="불" type="pin" size={24} imageUrl="https://cdn.imstargg.com/brawler/pin/16000002.webp" />,
    "pin-initial": <BrawlerAvatar name="스튜" type="pin" size={24} imageUrl={null} />,
    player: <BrawlerAvatar name="Moonlight" type="player" imageUrl="https://cdn.imstargg.com/player/icon/28000624.png" />,
    "player-initial": <BrawlerAvatar name="모래시계" type="player" imageUrl={null} />,
    "player-64": <Surface name="profile"><BrawlerAvatar name="HelloWorld" type="player" size={64} imageUrl="https://cdn.imstargg.com/player/icon/28000000.png" /></Surface>,
    "club-64": <Surface name="profile"><BrawlerAvatar name="브롤 연구소" type="club" size={64} imageUrl="https://cdn.imstargg.com/club/badge/8000021.png" /></Surface>,
    "club-empty": <BrawlerAvatar name="브롤 연구소" type="club" imageUrl={null} />,
  },
  "tier-badge": {
    S: <TierBadge tier="S" />,
    A: <TierBadge tier="A" />,
    B: <TierBadge tier="B" />,
    C: <TierBadge tier="C" />,
    D: <TierBadge tier="D" />,
    "20": <TierBadge tier="S" size={20} />,
    "rank-1": <TierBadge rank={1} />,
    "rank-2": <TierBadge rank={2} />,
    "rank-3": <TierBadge rank={3} />,
  },
  delta: {
    up: <Delta value={8} />,
    down: <Delta value={-6} />,
    flat: <Delta value={0} />,
  },
  chip: {
    text: <Chip>챌린지</Chip>,
    image: <Surface name="card"><Chip image="/assets/icon_trophy.webp">현재 진행 중</Chip></Surface>,
  },
  "mode-tile": {
    icon: <ModeTile mode="brawl-hockey" iconUrl={`${MODE_ICON}/45.png`} />,
    name: <ModeTile mode="heist" iconUrl={`${MODE_ICON}/2.webp`} name="하이스트" />,
    other: <ModeTile mode={null} iconUrl={`${MODE_ICON}/22.webp`} name="바스켓 브롤" />,
  },
  "game-text": {
    name: <GameText size="name">콜트</GameText>,
    band: <GameText size="band">젬그랩</GameText>,
    // 폭 360 인 화면의 이벤트 카드(104)에서 그림과 여백을 뺀 자리
    "band-long": <View style={{ width: 70 }}><GameText size="band">5대5 클린 아웃</GameText></View>,
  },
};

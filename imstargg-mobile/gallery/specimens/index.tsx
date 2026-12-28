import { useState, type ReactNode } from "react";
import { View } from "react-native";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { Button, IconButton } from "~/ds/Button";
import { Chip } from "~/ds/Chip";
import { FilterChips, SegmentedControl } from "~/ds/choices";
import { Delta } from "~/ds/Delta";
import { GameText } from "~/ds/GameText";
import { Icon } from "~/ds/Icon";
import { ModeTile } from "~/ds/ModeTile";
import { Surface, type ColorName } from "~/ds/Surface";
import { Tabs } from "~/ds/Tabs";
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

const ignore = () => undefined;

/** 눌러서 바뀌는 견본. 시안과 다른 값에서 시작하고 시안의 것을 눌러 견준다. */
function Choosing({ start, children }: { start: string; children: (value: string, choose: (value: string) => void) => ReactNode }) {
  const [value, choose] = useState(start);
  return children(value, choose);
}

/** 놓인 줄의 폭을 채우는 부품의 자리. 대화상자 안이면 그 폭까지다. */
const Line = ({ maxWidth, children }: { maxWidth?: number; children: ReactNode }) => <View style={{ width: "100%", maxWidth }}>{children}</View>;

const PLAYER_TABS = [
  { key: "battles", label: "배틀" },
  { key: "brawlers", label: "브롤러", count: "107/108" },
] as const;
const RANKING_TABS = [
  { key: "players", label: "플레이어" },
  { key: "clubs", label: "클럽" },
  { key: "brawlers", label: "브롤러별" },
] as const;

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
  button: {
    primary: <Button variant="primary" onPress={ignore}>검색</Button>,
    "primary-icon": <Button variant="primary" icon="refresh-cw" onPress={ignore}>다시 시도</Button>,
    "primary-profile": <Surface name="profile"><Button variant="primary" icon="refresh-cw" onPress={ignore}>갱신</Button></Surface>,
    "secondary-canvas": <Button variant="secondary" role="link" onPress={ignore}>홈으로</Button>,
    "secondary-card": <Surface name="card"><Button variant="secondary" onPress={ignore}>더 보기</Button></Surface>,
    "secondary-float": <Surface name="float"><Button variant="secondary" onPress={ignore}>다시 시도</Button></Surface>,
    text: <Surface name="card"><Button variant="text" onPress={ignore}>전체 보기</Button></Surface>,
    "text-icon": <Surface name="header"><Button variant="text" icon="circle-question-mark" onPress={ignore}>태그 찾는 법</Button></Surface>,
    busy: <Button variant="primary" icon="loader-circle" busy onPress={ignore}>불러오는 중…</Button>,
    "busy-no-icon": <Button variant="secondary" busy onPress={ignore}>더 보기</Button>,
    disabled: <Button variant="primary" disabled onPress={ignore}>검색</Button>,
  },
  "icon-button": {
    "20": <Surface name="float"><IconButton icon="x" label="닫기" onPress={ignore} /></Surface>,
    "16": <Surface name="profile"><IconButton icon="copy" iconSize={16} label="태그 #2YQ8L0CC 복사" onPress={ignore} /></Surface>,
  },
  "segmented-control": {
    fill: (
      <Choosing start="dist">
        {(value, choose) => (
          <SegmentedControl
            label="보기 전환"
            value={value}
            options={[{ value: "members", label: "멤버" }, { value: "dist", label: "트로피 분포" }]}
            onValueChange={choose}
            fill
          />
        )}
      </Choosing>
    ),
    canvas: (
      <Line>
        <Choosing start="easy">
          {(value, choose) => (
            <SegmentedControl
              label="상대 목록"
              value={value}
              options={[{ value: "hard", label: "어려운 상대" }, { value: "easy", label: "쉬운 상대" }]}
              onValueChange={choose}
            />
          )}
        </Choosing>
      </Line>
    ),
    float: (
      <Surface name="float">
        <Line maxWidth={346}>
          <Choosing start="player">
            {(value, choose) => (
              <SegmentedControl
                label="태그 종류"
                value={value}
                options={[{ value: "player", label: "플레이어 태그" }, { value: "club", label: "클럽 태그" }]}
                onValueChange={choose}
              />
            )}
          </Choosing>
        </Line>
      </Surface>
    ),
  },
  "filter-chips": {
    battles: (
      <Line>
        <Choosing start="trophy">
          {(value, choose) => (
            <FilterChips
              label="전투 유형"
              value={value}
              options={[
                { value: "all", label: "전체" },
                { value: "trophy", label: "트로피전" },
                { value: "ranked", label: "경쟁전" },
                { value: "friendly", label: "친선" },
                { value: "other", label: "기타" },
              ]}
              onValueChange={choose}
            />
          )}
        </Choosing>
      </Line>
    ),
  },
  tabs: {
    count: (
      <Line>
        <Choosing start="brawlers">
          {(current, choose) => <Tabs label="플레이어 보기" items={PLAYER_TABS} current={current} onPress={choose} />}
        </Choosing>
      </Line>
    ),
    "count-current": (
      <Line>
        <Choosing start="battles">
          {(current, choose) => <Tabs label="플레이어 보기" items={PLAYER_TABS} current={current} onPress={choose} />}
        </Choosing>
      </Line>
    ),
    // 목차는 화면 끝까지 뻗은 띠 안에 있다
    four: (
      <View style={{ alignSelf: "stretch", marginHorizontal: -space[16], paddingHorizontal: space[16], backgroundColor: colors.canvas }}>
        <Choosing start="build">
          {(current, choose) => (
            <Tabs
              label="목차"
              items={[
                { key: "overview", label: "개요" },
                { key: "matchups", label: "이기는 법" },
                { key: "maps", label: "이벤트" },
                { key: "build", label: "빌드" },
              ]}
              current={current}
              onPress={choose}
            />
          )}
        </Choosing>
      </View>
    ),
    start: (
      <Choosing start="clubs">
        {(current, choose) => <Tabs label="랭킹 종류" items={RANKING_TABS} current={current} onPress={choose} layout="start" />}
      </Choosing>
    ),
    "start-last": (
      <Choosing start="players">
        {(current, choose) => <Tabs label="랭킹 종류" items={RANKING_TABS} current={current} onPress={choose} layout="start" />}
      </Choosing>
    ),
  },
};

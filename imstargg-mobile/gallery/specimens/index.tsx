import { useRef, useState, type ReactNode, type Ref } from "react";
import { Keyboard, Pressable, View, type HostInstance } from "react-native";
import type { StatsPatch } from "@/domains/statistics/patch";
import { DEFAULT_TIER_RANGE } from "@/domains/statistics/ranges";
import { BrawlerAvatar } from "~/ds/BrawlerAvatar";
import { Button, IconButton } from "~/ds/Button";
import { Card, FoldCard } from "~/ds/Card";
import { Chip } from "~/ds/Chip";
import { FilterChips, SegmentedControl } from "~/ds/choices";
import { Delta } from "~/ds/Delta";
import { Dialog } from "~/ds/Dialog";
import { GameImage } from "~/ds/GameImage";
import { GameText } from "~/ds/GameText";
import { HighlightText } from "~/ds/HighlightText";
import { Icon } from "~/ds/Icon";
import { MetricDescription } from "~/ds/MetricDescription";
import { ModeTile } from "~/ds/ModeTile";
import { AnchoredOverlay } from "~/ds/overlay/AnchoredOverlay";
import { useOverlayRoot } from "~/ds/overlay/OverlayRoot";
import type { Anchor } from "~/ds/overlay/place";
import { PageHead } from "~/ds/PageHead";
import { SearchField } from "~/ds/SearchField";
import { Select } from "~/ds/Select";
import { Skeleton } from "~/ds/Skeleton";
import { SmallLink } from "~/ds/SmallLink";
import { PageState, StateView } from "~/ds/StateView";
import { Surface, type ColorName } from "~/ds/Surface";
import { RankCell } from "~/ds/table/RankCell";
import { Tabs } from "~/ds/Tabs";
import { Text, type TextType } from "~/ds/Text";
import { TextArea } from "~/ds/TextArea";
import { TierBadge } from "~/ds/TierBadge";
import { colors, space, surfaceColors, tierColors } from "~/ds/tokens";
import { TOUCH_MIN } from "~/ds/touch";
import { CONTENT_MAX } from "~/features/feedback/FeedbackDialog";
import { FeedbackButton, FeedbackLink } from "~/features/feedback/FeedbackLink";
import { Footer } from "~/features/screen/Footer";
import { StatsFilterBar } from "~/features/stats-filter/StatsFilterBar";
import { StatsMetaLine, WaitingStatsMetaLine } from "~/features/stats-meta/StatsMetaLine";
import { TagCopyButton } from "~/features/tag-copy/TagCopyButton";
import { TagGuideButton } from "~/features/tag-guide/TagGuideButton";
import { LicensesButton } from "~/screens/about/LicensesDialog";
import { TrophyDistribution, WaitingDistribution } from "~/screens/club/TrophyDistribution";
import { BATTLE_ROW, LOADING_BATTLES, MODE_WIN_RATES, RECENT_SUMMARY } from "./battles";
import { BRAWLER_HERO, KEY_CARD } from "./brawler";
import { BRAWLER_INFO } from "./brawlerInfo";
import { BRAWLER_SECTIONS } from "./brawlerSections";
import { MAP_HERO } from "./event";
import { EVENT_MAP } from "./eventMap";
import { EVENT_CARD } from "./events";
import { minutesAgo, PLAYER_HEAD, PROFILE_HERO } from "./heads";
import { HOME as HOME_PARTS } from "./home";
import { ENEMY_TABLE, MATCHUPS } from "./matchups";
import { ITEM_SLOTS, ROLE_FILTER } from "./ownedBrawlers";
import { SEARCH_RESULT } from "./search";
import { TABLES } from "./table";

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
  "caption-mark": ["ink", "#2PQ9L8YV"],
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
const PIN = "https://cdn.imstargg.com/brawler/pin";
const MODE_ICON = "https://cdn.imstargg.com/event/mode/icon";

const ignore = () => undefined;

/** 만지면 바뀌는 견본. 고르는 부품은 시안과 다른 값에서 시작하고 시안의 것을 눌러 견준다. */
function Choosing({ start, children }: { start: string; children: (value: string, choose: (value: string) => void) => ReactNode }) {
  const [value, choose] = useState(start);
  return children(value, choose);
}

/** 놓인 줄의 폭을 채우는 부품의 자리. 대화상자 안이면 그 폭까지다. */
const Line = ({ maxWidth, children }: { maxWidth?: number; children: ReactNode }) => <View style={{ width: "100%", maxWidth }}>{children}</View>;

/** 불러오는 자리. 덩어리는 늦게 나타나므로 재기 전에 기다리게 알린다. */
const Loading = ({ children }: { children: ReactNode }) => <View aria-busy>{children}</View>;

/** 카드 안에 놓인 상태. */
const InCard = ({ children }: { children: ReactNode }) => <Line><Surface name="card">{children}</Surface></Line>;

/** 창을 여는 자리. */
const Opener = ({ label, onPress, ref }: { label: string; onPress: () => void; ref: Ref<HostInstance> }) => (
  <Pressable ref={ref} role="button" onPress={onPress} style={{ justifyContent: "center", minWidth: TOUCH_MIN, height: TOUCH_MIN }}>
    <Text type="body-compact-strong">{label}</Text>
  </Pressable>
);

type OpeningDialogProps = { label: string; title: string; table?: boolean; children: ReactNode };

/** 누르면 대화상자가 열린다. */
function OpeningDialog({ label, title, table, children }: OpeningDialogProps) {
  const opener = useRef<HostInstance>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button ref={opener} variant="text" onPress={() => setOpen(true)}>{label}</Button>
      {open ? <Dialog title={title} table={table} opener={opener} onClose={() => setOpen(false)}>{children}</Dialog> : null}
    </>
  );
}

/** 여러 줄을 적는 칸. */
const Writing = ({ start }: { start: string }) => (
  <Choosing start={start}>
    {(value, write) => <TextArea label="의견" value={value} onValueChange={write} maxLength={CONTENT_MAX} />}
  </Choosing>
);

/** 창의 면과 그 안의 폭. */
const InDialog = ({ children }: { children: ReactNode }) => (
  <Surface name="float"><View style={{ width: "100%", maxWidth: 346, backgroundColor: colors["surface-float"] }}>{children}</View></Surface>
);

const HIDDEN_KEYBOARD = { isVisible: Keyboard.isVisible, metrics: Keyboard.metrics };
const SHOWN_KEYBOARD = { isVisible: () => true, metrics: () => ({ height: 300 }) };

/** 누르면 창이 열리고 이어서 자판이 뜬다. 브라우저에는 자판이 없어 300 을 가린 것으로 답한다. 자판은 그리지 않는다. */
function OpeningWithKeyboard({ label, title, children }: { label: string; title: string; children: ReactNode }) {
  const opener = useRef<HostInstance>(null);
  const [state, setState] = useState<"closed" | "open" | "typing">("closed");
  const show = () => {
    setState("open");
    // 창은 열 때 떠 있던 자판을 피하지 않는다. 창이 선 뒤에 띄운다
    requestAnimationFrame(() => {
      Object.assign(Keyboard, SHOWN_KEYBOARD);
      setState("typing");
    });
  };
  const close = () => {
    Object.assign(Keyboard, HIDDEN_KEYBOARD);
    setState("closed");
  };
  return (
    <>
      <Button ref={opener} variant="text" onPress={show}>{label}</Button>
      {state === "closed" ? null : <Dialog title={title} opener={opener} onClose={close}>{children}</Dialog>}
    </>
  );
}

/** 누르면 그 자리에 창이 뜬다. */
function OpeningAnchored({ label, text }: { label: string; text: string }) {
  const { measure } = useOverlayRoot();
  const opener = useRef<HostInstance>(null);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  return (
    <>
      <Opener ref={opener} label={label} onPress={() => setAnchor(measure(opener.current!))} />
      {anchor ? (
        <AnchoredOverlay anchor={anchor} width={200} height={TOUCH_MIN} opener={opener} onClose={() => setAnchor(null)}>
          {() => (
            <View style={{ paddingVertical: space[8], paddingHorizontal: space[12] }}>
              <Text type="body-compact">{text}</Text>
            </View>
          )}
        </AnchoredOverlay>
      ) : null}
    </>
  );
}

const TAG_TYPES = (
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
);

const TROPHY = "/assets/icon_trophy.webp";
const TIER_RANGE = (
  <Choosing start="t1000">
    {(value, choose) => (
      <Select
        label="티어 구간"
        value={value}
        options={[
          { value: "t1000", label: "트로피 1,000+", image: TROPHY },
          { value: "t1500", label: "트로피 1,500+", image: TROPHY },
          { value: "t2000", label: "트로피 2,000+", image: TROPHY },
          { value: "t2500", label: "트로피 2,500+", image: TROPHY },
          { value: "t3000", label: "트로피 3,000+", image: TROPHY },
          { value: "mythic", label: "신화+", image: "/assets/ranked_mythic_1.png" },
          { value: "legendary", label: "전설+", image: "/assets/ranked_legendary_1.png" },
          { value: "masters", label: "마스터+", image: "/assets/ranked_masters_1.png" },
        ]}
        onValueChange={choose}
      />
    )}
  </Choosing>
);
export const BRAWLERS = ["쉘리", "콜트", "불", "브록", "리코", "스파이크", "발리", "제시", "니타", "다이너마이크"].map((label, i) => ({
  value: label,
  label,
  image: `${PIN}/${16000000 + i}.webp`,
}));
const ALL_MODES = <Select label="모드" value="all" options={[{ value: "all", label: "전체 모드" }]} onValueChange={ignore} />;

const PATCHES: readonly StatsPatch[] = ["2026-11-11", "2026-11-03"].map((patchDate) => ({ patchDate, lastBattleAt: `${patchDate}T00:00:00Z` }));

/** 브롤러 목록의 거르기 줄. 화면의 좌우 여백 밖으로 뻗는다. */
function BrawlerFilter({ patches }: { patches?: readonly StatsPatch[] }) {
  const [tierRange, setTierRange] = useState(DEFAULT_TIER_RANGE);
  const [patchDate, setPatchDate] = useState("2026-11-11");
  return (
    <View style={{ alignSelf: "stretch", marginHorizontal: -space[16], paddingHorizontal: space[16] }}>
      <StatsFilterBar tierRange={tierRange} onTierRangeChange={setTierRange} patches={patches} patchDate={patchDate} onPatchDateChange={setPatchDate}>
        <Choosing start="all">
          {(value, choose) => (
            <Select
              label="역할"
              value={value}
              options={[{ value: "all", label: "전체 역할", closedLabel: "역할" }, { value: "tank", label: "탱커" }]}
              onValueChange={choose}
            />
          )}
        </Choosing>
      </StatsFilterBar>
    </View>
  );
}

/** 지표의 이름과 바로 뒤의 물음표. */
const Metric = ({ name, text }: { name: string; text: string }) => (
  <View style={{ flexDirection: "row", alignItems: "center" }}>
    <Text type="label" color="ink-2">{name}</Text>
    <MetricDescription metric={name} text={text} />
  </View>
);
const PICK_RATE = <Metric name="픽률" text="전투 100판에 이 브롤러가 나온 횟수예요." />;

const HOME = <Button variant="secondary" role="link" onPress={ignore}>홈으로</Button>;
const TAG_GUIDE = <Button variant="text" icon="circle-question-mark" onPress={ignore}>태그 찾는 법</Button>;

/** 홈의 카드 셋이 380 을 사이 8 로 나눈 폭. */
const BEST_CARD = (380 - space[8] * 2) / 3;
/** 이벤트 상세의 머리에서 초상 셋이 236 을 사이 8 로 나눈 폭. */
const BEST_PICK = (236 - space[8] * 2) / 3;

const PLAYER_TABS = [
  { key: "battles", label: "배틀" },
  { key: "brawlers", label: "브롤러", count: "107/108" },
] as const;
const WAITING_PLAYER_TABS = [PLAYER_TABS[0], { ...PLAYER_TABS[1], count: null }] as const;
const UNKNOWN_PLAYER_TABS = [PLAYER_TABS[0], { ...PLAYER_TABS[1], count: "" }] as const;
const RANKING_TABS = [
  { key: "players", label: "플레이어" },
  { key: "clubs", label: "클럽" },
  { key: "brawlers", label: "브롤러별" },
] as const;

/** 시안의 여덟 구간. 앱의 구간은 2만 간격이다. */
const DISTRIBUTION = ([["5만+", 1], ["4.5–5만", 2], ["4–4.5만", 5], ["3.5–4만", 9], ["3–3.5만", 7], ["2.5–3만", 3], ["2–2.5만", 1], ["2만 미만", 0]] as const).map(
  ([label, count]) => ({ label, count, share: count / 9 }),
);

const OPINION = "콜트로 이겼는데 전적에는 졌다고 나와요.\n다시 갱신해도 그대로예요. 모드는 젬 그랩이에요.";

/** 부품 → 상태 → 견본. 화면에서는 `<부품>/<상태>` 가 testID 다. 글과 값은 시안과 같게 둔다. */
export const SPECIMENS: Record<string, Record<string, ReactNode>> = {
  text: Object.fromEntries(
    Object.entries(TEXTS).map(([type, [color, text]]) => [type, <Text key={type} type={type as TextType} color={color}>{text}</Text>]),
  ),
  icon: {
    "arrow-down-wide-narrow": <Icon name="arrow-down-wide-narrow" color={colors.ink} filled />,
    "arrow-up-narrow-wide": <Icon name="arrow-up-narrow-wide" color={colors["ink-2"]} />,
    check: <Icon name="check" size={16} color={colors.ink} />,
    "chevron-down": <Icon name="chevron-down" size={16} color={colors["ink-2"]} />,
    "chevron-left": <Icon name="chevron-left" color={colors["header-ink"]} />,
    "chevron-right": <Icon name="chevron-right" size={16} color={colors["ink-2"]} />,
    "chevrons-up-down": <Icon name="chevrons-up-down" size={14} color={colors["ink-3"]} />,
    "circle-alert": <Icon name="circle-alert" size={16} color={colors.down} />,
    "circle-dashed": <Icon name="circle-dashed" color={colors["ink-3"]} />,
    "circle-question-mark": <Icon name="circle-question-mark" size={14} color={colors["ink-3"]} />,
    copy: <Icon name="copy" size={16} color={surfaceColors.profile["ink-2"]} />,
    flame: <Icon name="flame" size={14} color={colors["ink-3"]} />,
    hourglass: <Icon name="hourglass" color={colors["ink-3"]} />,
    info: <Icon name="info" color={colors.ink} />,
    "loader-circle": <Icon name="loader-circle" color={colors["on-ink"]} />,
    "refresh-cw": <Icon name="refresh-cw" color={surfaceColors.profile["on-ink"]} />,
    search: <Icon name="search" color={colors["ink-3"]} />,
    shield: <Icon name="shield" color={colors["ink-2"]} />,
    star: <Icon name="star" size={12} color={tierColors.S.ink} filled />,
    swords: <Icon name="swords" size={14} color={colors["ink-3"]} />,
    trophy: <Icon name="trophy" size={16} color={colors["ink-3"]} />,
    user: <Icon name="user" color={colors["ink-2"]} />,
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
    fill: <View style={{ width: BEST_CARD }}><BrawlerAvatar name="콜트" rarity="rare" size="fill" imageUrl={COLT} /></View>,
    column: <View style={{ width: BEST_PICK }}><BrawlerAvatar name="앰버" rarity="legendary" size="column" imageUrl={`${PORTRAIT}/16000040.webp`} /></View>,
    pin: <BrawlerAvatar name="불" type="pin" size={24} imageUrl={`${PIN}/16000002.webp`} />,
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
    label: <Delta value={84} type="label" />,
  },
  "rank-cell": {
    first: <RankCell rank={1} change={0} />,
    up: <RankCell rank={2} change={2} />,
    down: <RankCell rank={4} change={-1} />,
    new: <RankCell rank={11} change="new" />,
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
  "game-image": {
    tint: (
      <View style={{ padding: space[8], backgroundColor: colors.ink }}>
        <GameImage src="/assets/icon_class_tank.svg" tint={colors["on-ink"]} style={{ width: 24, height: 24 }} />
      </View>
    ),
  },
  "game-text": {
    name: <GameText size="name">콜트</GameText>,
    // 폭 360 인 화면의 머리에서 초상과 정보 버튼을 뺀 자리
    "name-long": <GameText size="name" width={80}>다이너마이크</GameText>,
    band: <GameText size="band">젬그랩</GameText>,
    // 폭 360 인 화면의 이벤트 카드(104)에서 그림과 여백을 뺀 자리
    "band-long": <View style={{ width: 70 }}><GameText size="band">5대5 클린 아웃</GameText></View>,
  },
  "highlight-text": {
    name: <HighlightText type="body-compact-strong" text="콜트장인" query="콜트" />,
    tag: <HighlightText type="data" text="#2PQ9L8YV" query="#2PQ9L8YV" />,
  },
  button: {
    primary: <Button variant="primary" onPress={ignore}>검색</Button>,
    "primary-icon": <Button variant="primary" icon="refresh-cw" onPress={ignore}>다시 시도</Button>,
    "primary-profile": <Surface name="profile"><Button variant="primary" icon="refresh-cw" onPress={ignore}>갱신</Button></Surface>,
    "secondary-canvas": <Button variant="secondary" role="link" onPress={ignore}>홈으로</Button>,
    "secondary-card": <Surface name="card"><Button variant="secondary" onPress={ignore}>더 보기</Button></Surface>,
    "secondary-float": <Surface name="float"><Button variant="secondary" onPress={ignore}>닫기</Button></Surface>,
    text: <Surface name="card"><Button variant="text" onPress={ignore}>전체 보기</Button></Surface>,
    "text-icon": <Surface name="header"><Button variant="text" icon="circle-question-mark" onPress={ignore}>태그 찾는 법</Button></Surface>,
    busy: <Button variant="primary" icon="loader-circle" busy onPress={ignore}>불러오는 중…</Button>,
    "busy-no-icon": <Surface name="float"><Button variant="primary" busy onPress={ignore}>보내기</Button></Surface>,
    disabled: <Surface name="float"><Button variant="primary" disabled onPress={ignore}>보내기</Button></Surface>,
  },
  "icon-button": {
    "20": <Surface name="float"><IconButton icon="x" label="닫기" onPress={ignore} /></Surface>,
    "16": <Surface name="profile"><IconButton icon="copy" iconSize={16} label="태그 #2YQ8L0CC 복사" onPress={ignore} /></Surface>,
    failed: <Surface name="profile"><IconButton icon="circle-alert" iconSize={16} color="down" label="태그 #2YQ8L0CC 복사" onPress={ignore} /></Surface>,
    filled: <IconButton icon="arrow-down-wide-narrow" color="ink" filled label="정렬 방향, 내림차순" onPress={ignore} />,
  },
  "small-link": {
    link: <SmallLink onPress={ignore}>Supercell&apos;s Fan Content Policy</SmallLink>,
    spaced: <SmallLink role="button" spaced onPress={ignore}>의견 보내기</SmallLink>,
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
          {TAG_TYPES}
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
    "count-waiting": (
      <Line>
        <Loading>
          <Choosing start="brawlers">
            {(current, choose) => <Tabs label="플레이어 보기" items={WAITING_PLAYER_TABS} current={current} onPress={choose} />}
          </Choosing>
        </Loading>
      </Line>
    ),
    "count-unknown": (
      <Line>
        <Choosing start="brawlers">
          {(current, choose) => <Tabs label="플레이어 보기" items={UNKNOWN_PLAYER_TABS} current={current} onPress={choose} />}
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
  "page-head": {
    ranking: <Line><PageHead title="트로피 랭킹" description="트로피가 가장 많은 플레이어 200명이에요" /></Line>,
  },
  "search-field": {
    filled: (
      <Line>
        <Choosing start="콜트">
          {(value, write) => <SearchField label="통합 검색" placeholder="#태그 또는 이름" value={value} onValueChange={write} onSubmit={ignore} />}
        </Choosing>
      </Line>
    ),
    tag: (
      <Line>
        <Choosing start="#2PQ9L8YV">
          {(value, write) => <SearchField label="통합 검색" placeholder="#태그 또는 이름" value={value} onValueChange={write} onSubmit={ignore} />}
        </Choosing>
      </Line>
    ),
    empty: (
      <Line>
        <Choosing start="">
          {(value, write) => <SearchField label="브롤러 이름 검색" placeholder="브롤러 이름" value={value} onValueChange={write} />}
        </Choosing>
      </Line>
    ),
  },
  "text-area": {
    empty: <InDialog><Writing start="" /></InDialog>,
    filled: <InDialog><Writing start={OPINION} /></InDialog>,
    full: <InDialog><Writing start={`${OPINION}\n`.repeat(50).slice(0, CONTENT_MAX)} /></InDialog>,
  },
  select: {
    canvas: TIER_RANGE,
    card: <Surface name="card">{ALL_MODES}</Surface>,
    field: (
      <Choosing start="battles">
        {(value, choose) => (
          <Select
            size="field"
            label="정렬"
            value={value}
            options={[{ value: "battles", label: "전투" }, { value: "win-rate", label: "승률" }, { value: "trophies", label: "트로피" }]}
            onValueChange={choose}
          />
        )}
      </Choosing>
    ),
    open: TIER_RANGE,
    long: (
      <Choosing start="쉘리">
        {(value, choose) => <Select label="브롤러" value={value} options={BRAWLERS} onValueChange={choose} />}
      </Choosing>
    ),
    "long-last": (
      <View style={{ alignSelf: "flex-end" }}>
        <Choosing start="다이너마이크">
          {(value, choose) => <Select label="브롤러" value={value} options={BRAWLERS} onValueChange={choose} />}
        </Choosing>
      </View>
    ),
  },
  "stats-filter": {
    list: <BrawlerFilter patches={PATCHES} />,
    waiting: <BrawlerFilter />,
  },
  "stats-meta": {
    line: <StatsMetaLine battles={1_284_302} lastBattleAt={minutesAgo(130)} />,
    "without-time": <StatsMetaLine battles={1_284_302} lastBattleAt={null} />,
    waiting: <WaitingStatsMetaLine width={208} />,
  },
  "metric-description": {
    label: PICK_RATE,
    open: PICK_RATE,
    long: <Metric name="상위 %" text="ImStarGG에 기록된 플레이어 가운데 경쟁전 점수가 위에서 몇 % 안인지예요. 작을수록 높은 순위예요." />,
  },
  card: {
    action: (
      <Line>
        <Card title="콜트에게 어려운 상대" action={<Button variant="text" onPress={ignore}>전체 보기</Button>} flush>{null}</Card>
      </Line>
    ),
    "title-after": (
      <Line>
        <Card title="잘 맞는 이벤트" titleAfter={<Chip image="/assets/icon_trophy.webp">현재 진행 중</Chip>} flush>{null}</Card>
      </Line>
    ),
    select: (
      <Line>
        <Card title="최근 전투" action={ALL_MODES} flush>{null}</Card>
      </Line>
    ),
    "title-long": (
      <Line>
        <Card title="래리 & 로리에게 어려운 상대" action={<Button variant="text" onPress={ignore}>전체 보기</Button>} flush>{null}</Card>
      </Line>
    ),
    headless: (
      <Line>
        <Card>
          <View aria-busy style={{ gap: space[12] }}>
            <View style={{ paddingVertical: space[2] }}><Skeleton width={196} height={12} /></View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: space[24] }}>
              <Skeleton shape="avatar" width={64} height={64} corner="pill" />
              <View style={{ flex: 1 }}><Skeleton height={88} /></View>
            </View>
          </View>
        </Card>
      </Line>
    ),
    fold: <Line><FoldCard title="클럽 소개">{null}</FoldCard></Line>,
    "fold-open": (
      <Line>
        <FoldCard title="클럽 소개">
          <Text type="body-compact">
            매일 저녁 9시 클럽 리그 함께 · 주간 클럽 퀘스트 참여 필수 · 3주 미접속 시 정리합니다 · 경쟁전 같이 할 분 환영, 디스코드 공지방에서 시간 맞춰요 · 신입은 첫 주 시니어가 함께 돌며 맵·조합을 알려 드립니다 · 비매너 채팅은 바로 내보냅니다
          </Text>
        </FoldCard>
      </Line>
    ),
  },
  skeleton: {
    line: <Loading><Skeleton width={112} /></Loading>,
    portrait: <Loading><Skeleton shape="portrait" /></Loading>,
    avatar: <Loading><Skeleton shape="avatar" /></Loading>,
    fill: <Loading><View style={{ width: BEST_CARD, aspectRatio: 1000 / 617 }}><Skeleton shape="fill" /></View></Loading>,
    button: <Surface name="profile"><Loading><Skeleton shape="avatar" width={112} height={44} corner={12} /></Loading></Surface>,
  },
  "state-view": {
    offline: (
      <Line>
        <Card flush>
          <StateView type="offline" message="인터넷에 연결되지 않았어요" action={<Button variant="secondary" onPress={ignore}>다시 시도</Button>} />
        </Card>
      </Line>
    ),
    error: (
      <InCard>
        <StateView type="error" message="전투 기록을 불러오지 못했어요" action={<Button variant="secondary" onPress={ignore}>다시 시도</Button>} />
      </InCard>
    ),
    empty: <InCard><StateView type="empty" message="전투 기록이 없어요. 전적 갱신을 눌러 주세요" /></InCard>,
    "no-result": (
      <InCard>
        <StateView type="no-result" message="‘가나다’와 일치하는 브롤러가 없어요" action={<Button variant="secondary" onPress={ignore}>검색어 지우기</Button>} />
      </InCard>
    ),
    insufficient: <InCard><StateView type="insufficient" message="데이터가 부족해요" /></InCard>,
    preparing: <InCard><StateView type="preparing" message="통계를 준비하고 있어요" /></InCard>,
    unsupported: <InCard><StateView type="unsupported" message="이 모드는 통계를 제공하지 않아요" /></InCard>,
  },
  "page-state": {
    error: (
      <Line>
        <PageState
          type="error"
          title="문제가 발생했어요"
          actions={<><Button variant="primary" icon="refresh-cw" onPress={ignore}>다시 시도</Button>{HOME}</>}
        />
      </Line>
    ),
    offline: (
      <Line>
        <PageState
          type="offline"
          title="인터넷에 연결되지 않았어요"
          actions={<Button variant="primary" icon="refresh-cw" onPress={ignore}>다시 시도</Button>}
        />
      </Line>
    ),
    update: (
      <Line>
        <PageState type="update" title="업데이트가 필요해요" actions={<Button variant="primary" onPress={ignore}>업데이트</Button>} />
      </Line>
    ),
    "not-found": (
      <Line>
        <PageState
          type="not-found"
          code="404"
          title="페이지를 찾을 수 없어요"
          actions={<Button variant="primary" role="link" onPress={ignore}>홈으로</Button>}
        />
      </Line>
    ),
    "no-record": (
      <Line>
        <PageState
          type="no-record"
          live
          tag="#2PQ9L8YV"
          title="플레이어 기록이 아직 없어요"
          actions={<><Button variant="primary" icon="refresh-cw" onPress={ignore}>불러오기</Button>{HOME}</>}
        >
          {TAG_GUIDE}
        </PageState>
      </Line>
    ),
    running: (
      <Line>
        <PageState
          type="no-record"
          live
          tag="#2PQ9L8YV"
          title="플레이어 기록이 아직 없어요"
          actions={<><Button variant="primary" icon="loader-circle" busy onPress={ignore}>불러오는 중…</Button>{HOME}</>}
        >
          {TAG_GUIDE}
        </PageState>
      </Line>
    ),
    "load-failed": (
      <Line>
        <PageState
          type="load-failed"
          live
          tag="#2PQ9L8YV"
          title="플레이어 기록이 아직 없어요"
          status="불러오지 못했어요"
          actions={<><Button variant="primary" icon="refresh-cw" onPress={ignore}>다시 시도</Button>{HOME}</>}
        >
          {TAG_GUIDE}
        </PageState>
      </Line>
    ),
    missing: (
      <Line>
        <PageState
          type="missing"
          live
          title="게임에 없는 플레이어 태그예요"
          search={
            <>
              <View style={{ flex: 1 }}>
                <Choosing start="#2PQ9L8YV">
                  {(value, write) => <SearchField label="플레이어 태그" placeholder="" clearable={false} value={value} onValueChange={write} onSubmit={ignore} />}
                </Choosing>
              </View>
              <Button variant="primary" onPress={ignore}>다시 검색</Button>
            </>
          }
          actions={HOME}
        >
          {TAG_GUIDE}
        </PageState>
      </Line>
    ),
  },
  footer: {
    // 띠는 화면 끝까지 뻗는다
    all: <View style={{ alignSelf: "stretch", marginHorizontal: -space[16] }}><Footer feedback={<FeedbackLink />} /></View>,
  },
  feedback: { empty: <FeedbackButton /> },
  licenses: { all: <LicensesButton /> },
  table: TABLES,
  dialog: {
    table: <OpeningDialog label="전체 보기" title="콜트에게 어려운 상대" table>{ENEMY_TABLE}</OpeningDialog>,
    keyboard: <OpeningWithKeyboard label="의견 보내기" title="의견 보내기"><Writing start={OPINION} /></OpeningWithKeyboard>,
  },
  home: HOME_PARTS,
  "event-map": EVENT_MAP,
  "event-card": EVENT_CARD,
  "map-hero": MAP_HERO,
  "search-result": SEARCH_RESULT,
  "profile-hero": PROFILE_HERO,
  "player-head": PLAYER_HEAD,
  "loading-battles": LOADING_BATTLES,
  "battle-row": BATTLE_ROW,
  "recent-summary": RECENT_SUMMARY,
  "mode-win-rates": MODE_WIN_RATES,
  "item-slots": ITEM_SLOTS,
  "role-filter": ROLE_FILTER,
  "brawler-info": BRAWLER_INFO,
  "brawler-hero": BRAWLER_HERO,
  "key-card": KEY_CARD,
  ...MATCHUPS,
  ...BRAWLER_SECTIONS,
  "trophy-distribution": {
    middle: <Line><TrophyDistribution rows={DISTRIBUTION} requiredAt={5} requiredTrophies={30_000} /></Line>,
    top: <Line><TrophyDistribution rows={DISTRIBUTION} requiredAt={0} requiredTrophies={60_000} /></Line>,
    bottom: <Line><TrophyDistribution rows={DISTRIBUTION.slice(0, -1)} requiredAt={7} requiredTrophies={10_000} /></Line>,
    waiting: <Line><WaitingDistribution /></Line>,
  },
  "tag-guide": {
    player: <TagGuideButton />,
    club: <TagGuideButton initialType="club" />,
  },
  "tag-copy": {
    idle: <Surface name="profile"><TagCopyButton tag="#88J8Q9RPV" /></Surface>,
  },
  "anchored-overlay": {
    start: <OpeningAnchored label="트로피 1,000+" text="트로피 1,000+" />,
    end: (
      <View style={{ alignSelf: "flex-end" }}>
        <OpeningAnchored label="승률" text="이 브롤러를 상대한 콜트의 승률이에요." />
      </View>
    ),
  },
};

// 만든 파일이다. 고치지 않는다(pnpm ds:sync). 원본: design-system/project 의 tokens.json · components/bundle.css

/** 이름으로 부르는 색. */
export const colors = {
  /** 페이지 바탕. 카드와 표는 그 위에 `surface` 로 올린다. 어두운 테마도 가장 어두운 검정이 아니라 한 단계 띄운 회색이다. */
  canvas: "#f2f3f5",
  /** 카드, 표 바탕. 테두리 없이 바탕과의 면 차이로 갈린다. */
  surface: "#ffffff",
  /** 카드·표 안에 놓인 컨트롤(검색 칸, 셀렉트, 보조 버튼, 칩, 세그먼트, 역할 칸)의 채움. 중립 아바타(플레이어 아이콘·클럽 배지 자리), 이벤트 맵 자리, 아이템 칸 바탕, 무승부·순위형 전투 행 면. */
  fill: "#f2f4f6",
  /** 채운 컨트롤과 셀렉트 목록 줄의 호버 바탕. */
  "fill-hover": "#eaedf0",
  /** 떠 있는 창(검색 드롭다운, 셀렉트 목록, 브롤러 정보 창) 바탕. 어두운 테마는 카드보다 한 단계 밝다. */
  "surface-float": "#ffffff",
  /** 대화상자 뒤 화면을 덮는 막. 뒤 화면이 눌리지 않음을 보인다. */
  scrim: "#16181d80",
  /** 표 행·접는 카드 머리·글자 버튼·아이콘 버튼의 호버 바탕. */
  "surface-hover": "#eef0f3",
  /** 면 안을 나누는 가는 선(검색 드롭다운 묶음 사이, 정보 창 부분 사이), 스켈레톤 덩어리. 카드·표에는 긋지 않는다. 뜻을 싣지 않는다. */
  line: "#e3e6ea",
  /** 뜻을 싣는 테두리: 미보유 아이템 점선, 아이템 칸, 순위 배지, 무 점선, 티어 D 점선. 컨트롤에는 긋지 않는다(채운 면). `canvas`·`surface` 위 3:1 이상. */
  "line-control": "#848a96",
  /** 본문 글자: `canvas`·`surface`·`fill`·`surface-hover` 위. 선택 상태와 주 버튼의 채움. */
  ink: "#16181d",
  /** 보조 글자: 메타 정보, 상태 문구, 핵심 지표의 이름. `canvas`·`surface`·`fill`·`surface-hover` 위. */
  "ink-2": "#4b515d",
  /** 흐린 글자: 꺼진 탭, 태그, 전투 수, 자리표시 글, 이번 시즌 전투가 없는 흐린 행, 모르는 값 '–'. `canvas`·`surface`·`fill`·`surface-hover` 위. */
  "ink-3": "#656b78",
  /** `ink` 채움(선택 칸, 주 버튼) 위의 글자와 아이콘. */
  "on-ink": "#ffffff",
  /** 헤더와 그 아래로 잇는 머리(목록 머리 띠, 홈)의 바탕. 밝은 테마는 흰 글자 로고를 얹는 어두운 띠, 어두운 테마는 `canvas` 와 같은 색이다. 어두운 글자 로고가 생기면 밝은 테마도 바탕색으로 바꾼다. */
  "header-bg": "#16181d",
  /** 헤더 글자, 지금 메뉴. `header-bg`·`header-field` 위. */
  "header-ink": "#ffffff",
  /** 헤더의 나머지 메뉴, 헤더 검색 칸의 자리표시 글과 아이콘. `header-bg`·`header-field` 위. */
  "header-ink-2": "#9aa0ab",
  /** 헤더 검색 칸과 헤더 아이콘 버튼 호버의 채움, 목록 머리 띠의 그림 뒤 비스듬한 면. */
  "header-field": "#2b3039",
  /** 승리 전투 행 면에 `surface` 와 10% 섞는 색, 최근 전투 요약 도넛의 승 호. `surface` 위 3:1 이상. */
  "win-bg": "#2563d9",
  /** 트로피·순위·승률 차이의 오름 글자와 '승리' 결과 글자. 부호와 함께 쓴다(+84, ▲2, +4.0%p). `canvas`·`surface`·승리 행 면 위. */
  up: "#2563d9",
  /** 트로피·순위·승률 차이의 내림 글자와 '패배' 결과 글자. 부호와 함께 쓴다(−12, ▼1, −2.2%p). `canvas`·`surface`·패배 행 면 위. 패배 행 면에 `surface` 와 10% 섞는 색, 최근 전투 요약 도넛의 패 호에 섞는 색이기도 하다. */
  down: "#b42318",
  /** 게임 결 글자의 채움: 브롤러 머리의 이름과 모드 띠의 모드 이름에만 쓴다. 늘 `game-stroke` 외곽선·아래 그림자와 함께 쓴다. 두 테마에서 같다. */
  "game-ink": "#ffffff",
  /** 게임 결 글자의 외곽선과 아래 그림자. 외곽선이 글자의 바탕 구실을 하므로 대비는 `game-ink` 와 이 색으로 잰다. */
  "game-stroke": "#16181d",
  /** 승리 전투 행의 면. */
  "victory-row": "#e9effb",
  /** 패배 전투 행의 면. */
  "defeat-row": "#f8e9e8",
  /** 최근 전투 요약 도넛의 패 호. */
  "defeat-arc": "#dd9c97",
  /** 맵 그림 위 남은 시간 칩의 반투명 바탕. */
  "map-chip": "#16181db8",
} as const;

/** 놓인 면에 따라 달라지는 색. 적지 않은 색은 colors 와 같다. canvas 쪽 바탕 · card 카드와 표 · float 떠 있는 창 · profile 플레이어와 클럽의 어두운 머리 · header 헤더와 홈의 머리. */
export const surfaceColors = {
  canvas: { "control-bg": "#ffffff" },
  card: { "control-bg": "#f2f4f6" },
  float: { "control-bg": "#f2f4f6", fill: "#f2f4f6", "surface-hover": "#eaedf0" },
  profile: { "control-bg": "#2c2c35", canvas: "#17171c", surface: "#202027", fill: "#2c2c35", "fill-hover": "#383842", "surface-float": "#2c2c35", scrim: "#00000099", "surface-hover": "#292930", line: "#33333d", "line-control": "#7e7e87", ink: "#ececef", "ink-2": "#c3c3c6", "ink-3": "#a3a3a9", "on-ink": "#17171c", "header-bg": "#17171c", "header-ink": "#ececef", "header-ink-2": "#9e9ea4", "header-field": "#2c2c35", "win-bg": "#6699f3", up: "#6699f3", down: "#ff9f97" },
  header: { "control-bg": "#2b3039", "surface-hover": "#2b3039", ink: "#ffffff", "ink-2": "#9aa0ab" },
} as const;

/** 티어 배지. D 만 채움 없이 점선 테두리다. */
export const tierColors = {
  S: { bg: "#16181d", ink: "#ffc60a" },
  A: { bg: "#454b57", ink: "#ffffff" },
  B: { bg: "#9aa0ab", ink: "#16181d" },
  C: { bg: "#d6dae0", ink: "#16181d" },
  D: { line: "#848a96", ink: "#4b515d" },
} as const;

/** 희귀도. 울트라 전설은 이 바탕 위에 물결 그림을 깐다. */
export const rarityColors = {
  starting: { bg: "#94d6f4", ink: "#16181d" },
  rare: { bg: "#2edd1c", ink: "#16181d" },
  "super-rare": { bg: "#1494fc", ink: "#16181d" },
  epic: { bg: "#b414ec", ink: "#ffffff" },
  mythic: { bg: "#f44444", ink: "#16181d" },
  legendary: { bg: "#fff11e", ink: "#16181d" },
  ultra: { bg: "#26003a", ink: "#ffffff" },
} as const;

/** 게임 모드. 색을 정하지 않은 모드는 other. card 는 이벤트 카드의 면이고 pressed 는 눌렀을 때다. */
export const modeColors = {
  "gem-grab": { bg: "#9a3df3", ink: "#ffffff", card: "#eddcfd", pressed: "#e5cdfc" },
  heist: { bg: "#d65cd3", ink: "#16181d", card: "#f8e2f7", pressed: "#f4d5f4" },
  bounty: { bg: "#00cfff", ink: "#16181d", card: "#d1f6ff", pressed: "#bdf3ff" },
  "brawl-ball": { bg: "#8ca0e0", ink: "#16181d", card: "#eaeef9", pressed: "#e1e6f7" },
  showdown: { bg: "#81d621", ink: "#16181d", card: "#e8f8d7", pressed: "#def4c5" },
  "hot-zone": { bg: "#e33b50", ink: "#000000", card: "#fadce0", pressed: "#f8ccd2" },
  knockout: { bg: "#f7831c", ink: "#16181d", card: "#fee9d6", pressed: "#fddfc4" },
  "brawl-hockey": { bg: "#d3d2ff", ink: "#16181d", card: "#f7f7ff", pressed: "#f4f3ff" },
  "clean-out": { bg: "#fd1cb8", ink: "#16181d", card: "#ffd6f2", pressed: "#fec4ed" },
  other: { bg: "#c9ced6", ink: "#16181d", card: "#ffffff", pressed: "#eef0f3" },
} as const;

/** 글자 묶음. 크기 · 줄 높이 · 굵기 · 자간을 따로 적지 않는다. */
export const textStyles = {
  /** 744 미만 페이지 제목, 상세 머리의 이름. */
  "title-2": { fontSize: 20, lineHeight: 28, fontWeight: 700, letterSpacing: -0.4 },
  /** 744 미만 카드 제목·구역 제목. */
  "title-section": { fontSize: 16, lineHeight: 24, fontWeight: 700, letterSpacing: 0 },
  /** 정보 창의 이름. */
  "title-4": { fontSize: 16, lineHeight: 24, fontWeight: 600, letterSpacing: 0 },
  /** 744 미만의 본문, 표 칸, 상태 문구. */
  "body-compact": { fontSize: 14, lineHeight: 20, fontWeight: 400, letterSpacing: 0 },
  /** 744 미만의 버튼, 셀렉트, 표의 이름 칸. */
  "body-compact-strong": { fontSize: 14, lineHeight: 20, fontWeight: 600, letterSpacing: 0 },
  /** 행의 주 정보를 맡는 작은 줄: 전투 행 둘째 줄, 펼친 팀 표의 이름 · 숫자, 빌드 아이템 · 보유율, 쇼다운 순위 카드, KPI 보조 줄, 표 보조 줄, 744 미만 목록 머리의 설명 한 줄. 두 모양이 같은 값이라 744 미만에도 쓴다. */
  data: { fontSize: 13, lineHeight: 18, fontWeight: 400, letterSpacing: 0 },
  /** data 줄 안에서 굵게 읽히는 글자: 전투 결과, 펼친 팀 표의 내 이름(다른 이름은 data), 이벤트 상세 머리의 모드 이름(744 미만). 두 모양에 쓴다. */
  "data-strong": { fontSize: 13, lineHeight: 18, fontWeight: 600, letterSpacing: 0 },
  /** 가장 작은 글자: 시간, 바닥글, 개수, 이벤트 카드, Lv. 표시. 744 미만의 메타 정보. 행의 주 정보는 data 를 쓴다. */
  caption: { fontSize: 12, lineHeight: 16, fontWeight: 400, letterSpacing: 0 },
  /** 표 열 제목, 묶음 머리, 핵심 지표 띠의 이름. */
  label: { fontSize: 12, lineHeight: 16, fontWeight: 600, letterSpacing: 0 },
  /** 칸 안의 글자 하나: 티어 배지(28px), 32~36px 얼굴의 첫 글자. 24px 배지는 13px, 20px 배지와 24px 얼굴은 12px. */
  badge: { fontSize: 14, lineHeight: 14, fontWeight: 700, letterSpacing: 0 },
  /** 744 미만의 핵심 숫자(P1 띠, 핵심 지표 띠). 값 앞 그림은 16px · 간격 4 다. */
  "metric-md": { fontSize: 22, lineHeight: 28, fontWeight: 800, letterSpacing: -0.44 },
  /** 744 미만의 표·역할 칸에서 강조하는 숫자(승률). */
  "metric-xs": { fontSize: 14, lineHeight: 20, fontWeight: 800, letterSpacing: -0.28 },
  /** 꺼진 탭과 헤더의 꺼진 메뉴. */
  tab: { fontSize: 15, lineHeight: 22, fontWeight: 500, letterSpacing: 0 },
  /** 켜진 탭과 켜진 메뉴. */
  "tab-strong": { fontSize: 15, lineHeight: 22, fontWeight: 700, letterSpacing: 0 },
  /** 검색 칸에 적는 글. */
  field: { fontSize: 16, lineHeight: 20, fontWeight: 400, letterSpacing: 0 },
  /** 검색 결과의 이름에서 맞은 글자, 도넛의 승률. */
  mark: { fontSize: 14, lineHeight: 20, fontWeight: 700, letterSpacing: 0 },
  /** 검색 결과의 태그에서 맞은 글자. */
  "data-mark": { fontSize: 13, lineHeight: 18, fontWeight: 700, letterSpacing: 0 },
  /** 검색 미리보기의 작은 글에서 맞은 태그. */
  "caption-mark": { fontSize: 12, lineHeight: 16, fontWeight: 700, letterSpacing: 0 },
  /** 소개처럼 읽는 글. */
  prose: { fontSize: 14, lineHeight: 22, fontWeight: 400, letterSpacing: 0 },
  /** 순위 아래의 오름 · 내림. */
  "rank-delta": { fontSize: 12, lineHeight: 14, fontWeight: 600, letterSpacing: 0 },
  /** 홈 '이번 패치 티어 상위' 의 승률. */
  "home-win-rate": { fontSize: 14, lineHeight: 20, fontWeight: 800, letterSpacing: 0 },
  /** 이벤트 상세 머리의 '전체 대비'. */
  "win-rate-diff": { fontSize: 12, lineHeight: 16, fontWeight: 800, letterSpacing: -0.24 },
  /** 티어 배지 24. */
  tier: { fontSize: 13, lineHeight: 13, fontWeight: 700, letterSpacing: 0 },
  /** 티어 배지 20, 얼굴 24 의 첫 글자. */
  "badge-small": { fontSize: 12, lineHeight: 12, fontWeight: 700, letterSpacing: 0 },
  /** 얼굴 64 의 첫 글자. */
  "badge-large": { fontSize: 24, lineHeight: 24, fontWeight: 700, letterSpacing: 0 },
  /** 게임 결 글자: 브롤러 머리의 이름. */
  "game-name": { fontSize: 20, lineHeight: 28, fontWeight: 700, letterSpacing: 0 },
  /** 게임 결 글자: 모드 띠의 모드 이름. */
  "game-mode": { fontSize: 12, lineHeight: 16, fontWeight: 700, letterSpacing: 0 },
} as const;

/** 간격. */
export const space = {
  /** 아이콘과 글자 사이처럼 가장 좁은 틈. */
  2: 2,
  /** 배지 안쪽, 같은 묶음 안 칩 사이. */
  4: 4,
  /** 작은 아이콘 버튼 묶음 사이, 얼굴 묶음의 틈. */
  6: 6,
  /** 컨트롤 사이, 표 칸 안 요소 사이. */
  8: 8,
  /** 컨트롤 좌우 안쪽, 표 칸 좌우 안쪽. */
  12: 12,
  /** 카드 안쪽, 모바일 좌우 여백. */
  16: 16,
  /** P1 띠 안쪽(데스크탑). */
  20: 20,
  /** 데스크탑 좌우 여백, 카드 사이. */
  24: 24,
  /** 화면 안 큰 묶음 사이. */
  32: 32,
  /** 상태 화면 위아래 안쪽. */
  40: 40,
  /** 페이지 머리 아래. */
  48: 48,
  /** 페이지 끝 여백. */
  64: 64,
} as const;

/** 모서리. */
export const radius = {
  /** 아이템 칸, 24px 얼굴, 희귀도 색 칸. */
  4: 4,
  /** 배지(티어·결과), 36px 얼굴. */
  6: 6,
  /** 데스크탑 조밀한 버튼(36px), 64px 얼굴. */
  8: 8,
  /** 컨트롤(버튼, 셀렉트, 검색 칸, 세그먼트, 역할 칸), 떠 있는 창, 744 이상의 카드·표·P1 띠·이벤트 카드. */
  12: 12,
  /** 744 미만의 카드·표·P1 띠·이벤트 카드. */
  16: 16,
  /** 필터 칩, 남은 시간 칩. */
  pill: 999,
} as const;

/** 컨트롤과 행의 크기. */
export const sizes = {
  /** 버튼·셀렉트·검색 칸·세그먼트·칩의 기본 높이. */
  "control-h": 44,
  /** 조밀한 컨트롤의 보이는 높이: 데스크탑(744 이상, 마우스로 쓰는 기기)의 표 안, 744 미만 한 줄 필터의 셀렉트(누르는 영역은 44px 그대로). */
  "control-h-dense": 36,
  /** 데스크탑 표 행 높이. */
  "row-h-desktop": 56,
  /** 744 미만 표 행 높이. */
  "row-h-mobile": 48,
  /** 얼굴 묶음, 핀, 검색 결과 안. 초상 칸은 이 높이에 폭 39px. */
  "avatar-24": 24,
  /** 744 미만의 표 행, 정보 창 머리. 초상 칸은 이 높이에 폭 52px. */
  "avatar-32": 32,
  /** 그림을 크게 보이는 자리(견본, 정보 화면). 초상 칸은 이 높이에 폭 104px. */
  "avatar-64": 64,
  /** 모바일 좌우 여백. */
  "gutter-mobile": 16,
  /** 헤더(메뉴 줄)의 높이. 상태 줄은 뺀 값이다. */
  "topbar-h": 48,
  /** 카드 머리의 높이. */
  "card-head-h": 48,
} as const;

/** 떠 있는 것에만 쓴다. */
export const shadows = {
  /** 검색 드롭다운, 셀렉트 목록, 브롤러 정보 창. */
  float: [{ offsetX: 0, offsetY: 8, blurRadius: 24, color: "#16181d24" }, { offsetX: 0, offsetY: 2, blurRadius: 6, color: "#16181d14" }],
} as const;

/** 움직임의 시간(ms)과 곡선(cubic-bezier 의 네 수). */
export const motion = {
  /** 눌러 줄어드는 시간. */
  press: 100,
  /** 채운 컨트롤이 눌린 동안의 크기. */
  "press-scale": 0.97,
  /** 색이 바뀌는 시간, 꺾쇠의 회전. */
  state: 150,
  /** 펼친 내용이 나타나는 시간. */
  reveal: 180,
  /** 헤더가 숨고 나오는 시간. */
  bar: 200,
  /** 기다림 표시를 늦추는 시간. */
  "delay-busy": 150,
  /** 자리가 움직이는 곡선. */
  ease: [0.2, 0.8, 0.2, 1],
} as const;

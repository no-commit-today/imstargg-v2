/**
 * 견주지 않을 것과 까닭. box 부품의 폭과 높이 · color 모든 색 · weight 글자 굵기 · room 글을 적을 수 있는 폭 · fills 바탕과 테두리 · marks 아이콘과 그림.
 * 글과 글의 자리 · 크기는 늘 견준다.
 */
export type Skip = Partial<Record<"box" | "color" | "weight" | "room" | "fills" | "marks", string>>;

type Shown = {
  /** 견본 안에서 누를 것의 이름. 견주기 · 넘침 · 누르는 범위 · 찍기를 누른 채로 한다. at 이나 그 안에 접는 것(details)이 있으면 시안도 펼친다. */
  press?: string;
  /** 견본 대신 잴 것의 testID. 뿌리에 그리는 떠 있는 창은 견본 안에 없다. */
  find?: string;
  /** 견본의 일부만 잴 때 그 자리의 선택자. 견본의 나머지 값이 시안과 다를 때 쓴다. */
  inside?: string;
  /** 화면을 이만큼 내린 채로 한다. */
  scroll?: number;
};

export type Place = Shown &
  (
    | {
        /** 앱 시안의 보드. 조절은 물음표 뒤에 적는다(`AppSearch?state=tag`). */
        board: string;
        /** 보드 안의 선택자. 보이는 것 가운데 처음 맞는 하나를 쓴다. */
        at: string;
        /** 먼저 초점을 둘 것의 선택자. 시안의 지표 설명은 물음표에 초점이 있는 동안 보인다. */
        focus?: string;
        /** 그리는 차례가 시안과 다른 까닭. 적으면 차례 대신 놓인 자리대로 늘어놓고 견준다. */
        byPlace?: string;
        skip?: Skip;
      }
    /** 시안에 없는 견본의 까닭. */
    | { none: string }
  );

const ONE_WEIGHT = "게임 글꼴은 한 굵기다. 시안은 700 을 적고 앱은 가짜로 굵어지지 않게 적지 않는다";

const HEAD_ONLY = "카드의 내용이 화면마다 달라 머리만 견준다. 시안의 면은 내용까지 덮는다";

const ANCHORED = "셀렉트의 목록과 지표 설명이 뜨는 바탕이다. 내용이 든 창은 그 부품의 견본에서 견준다";

const HERO_TONE = "앱은 색 면을 svg 로, 시안은 가짜 요소로 칠한다. 색 면 · 초상 · 버튼의 자리는 parts.spec.ts 가 견준다";

const MAP_TONE = "앱은 색 면을 svg 로, 시안은 가짜 요소로 칠한다. 색 면과 나머지 그림 · 바탕의 자리는 parts.spec.ts 가 견준다";
const mapHero = (board: string): Place => ({ board, at: ".isg-maphero", skip: { fills: MAP_TONE, marks: MAP_TONE } });

const NO_SUCH_RESULT = "시안에 이벤트 묶음과 실패가 없다";

const RENEWAL_BESIDE = "앱은 버튼을 이름 옆에, 문구를 태그 옆에 두고 읽는 차례도 그대로다. 시안은 버튼과 문구를 한 묶음으로 뒤에 둔다";

/** 이 견본들은 기록의 값이 시안과 달라 어두운 띠만 견준다. 여백의 틀과 머리의 뿌리를 지나 첫째다. */
const renewal = (state: string): Place => ({ board: `AppPlayer?renewal=${state}`, at: ".isg-profile__band", inside: "> * > * > *", byPlace: RENEWAL_BESIDE });

const clubHead = (board: string): Place => ({ board, at: ".isg-profile", byPlace: RENEWAL_BESIDE, skip: { weight: "시안의 유형 칩은 보통 굵기고 웹과 앱의 칩은 600 이다" } });

const NOT_ON_BOARD = "시안에 없는 갱신의 모습이다. 높이와 겹침을 parts.spec.ts 가 본다";

const LONGEST = "시안에 없는 가장 긴 값이다";

const battle = (name: string) => ({ board: "AppPlayer", at: `.l-battle:has([aria-label="${name} 팀 상세"])` });

const writing = (state: string): Place => ({ board: `AppFeedback?state=${state}`, at: ".isg-dialog__body .l-stack-8", inside: "> * > *" });

const PREVIEW_SIZES = "치수를 parts.spec.ts 가 본다";

const ONE_LINE = "시안은 점선이 사이에 있는 모습뿐이다";

export const ROW_FILLS = "시안은 표를 감싼 카드와 머리칸이, 앱은 머리와 줄이 저마다 바탕을 칠한다";

const head = (board: string, table = ".isg-table"): Place => ({ board, at: `${table} thead > tr`, skip: { fills: ROW_FILLS } });
const row = (board: string, at: string): Place => ({ board, at: `.isg-table__row${at}`, skip: { fills: ROW_FILLS } });

/** 견본(gallery/specimens)의 testID → 견줄 시안의 자리. */
export const PLACES: Record<string, Place> = {
  "text/title-2": { board: "AppError", at: ".isg-state__title" },
  "text/title-section": { board: "AppBrawler", at: '.isg-card__title:text-is("빌드")' },
  "text/title-4": { board: "AppBrawlerInfo", at: ".isg-popover__name", skip: { box: "시안의 이름은 칸의 폭을 다 쓴다" } },
  "text/body-compact": { board: "AppOfflineHome", at: ".isg-state__msg" },
  "text/body-compact-strong": { board: "AppBrawler", at: ".isg-select__value" },
  "text/data": { board: "AppBrawler", at: '.isg-table__sub:text-is("브롤 하키 · 10시간 남음")' },
  "text/data-strong": { board: "AppBrawler", at: '.data-strong:text-is("100.0%")' },
  "text/caption": { board: "AppBrawler", at: ".isg-hero__meta" },
  "text/label": { board: "AppBrawler", at: 'h3.label:text-is("가젯")' },
  "text/badge": { board: "AppRanking", at: ".isg-avatar__initial" },
  "text/metric-md": { board: "AppBrawler", at: '.isg-keys__value:text-is("46.2%")', skip: { box: "시안의 값은 칸의 폭을 다 쓴다" } },
  "text/metric-xs": { board: "AppBrawler", at: '.isg-table__name > .isg-table__strong:text-is("49.7%")' },
  "text/tab": { board: "AppPlayer", at: '.isg-tabs__name:text-is("브롤러")' },
  "text/tab-strong": { board: "AppPlayer", at: '.isg-tabs__name:text-is("배틀")' },
  "text/field": { none: "입력 칸 안에만 있는 글자다. 검색 칸의 견본에서 견준다" },
  "text/mark": { board: "AppPlayer", at: ".isg-donut__pct" },
  "text/data-mark": { board: "AppSearch?state=tag", at: ".isg-table__sub-text:has(> mark)" },
  "text/caption-mark": { none: "태그를 친 미리보기에만 있고 시안에 없다" },
  "text/prose": { board: "AppAbout", at: ".isg-prose.l-muted" },
  "text/rank-delta": { board: "AppRanking", at: ".isg-rank > .isg-delta--up" },
  "text/home-win-rate": { board: "AppHome", at: '.isg-best__stat > span:not(.isg-tier):has-text("55.8%")' },
  "text/win-rate-diff": { board: "AppMap", at: '.isg-maphero__pick > strong:text-is("+5.7%p")' },
  "text/tier": { none: "배지 안에만 있는 글자다" },
  "text/badge-small": { none: "배지 안에만 있는 글자다" },
  "text/badge-large": { none: "시안의 얼굴 64 에는 모두 그림이 있다" },

  "icon/arrow-down-wide-narrow": { board: "AppPlayerBrawlers", at: ".isg-filters__dir-desc" },
  "icon/arrow-up-narrow-wide": { none: "시안은 내림차순만 보인다" },
  "icon/check": { board: "AppSelectLong", at: '[aria-selected="true"] > svg' },
  "icon/chevron-down": { board: "AppBrawler", at: ".isg-select > svg" },
  // 뒤로 버튼은 iOS 에만 있다
  "icon/chevron-left": { board: "AppBrawlerIos", at: '[aria-label="뒤로"] > svg' },
  "icon/chevron-right": { board: "AppSearch?state=tag", at: ".l-go > svg" },
  "icon/chevrons-up-down": { board: "AppClub", at: ".isg-table__sort-idle" },
  "icon/circle-alert": { board: "AppPlayerNotFound?state=failed", at: '[role="status"] > svg' },
  "icon/circle-dashed": { board: "AppBrawler?state=insufficient", at: ".isg-keycard__state > svg" },
  "icon/circle-question-mark": { board: "AppBrawler", at: ".isg-metric-btn > svg" },
  "icon/copy": { board: "AppClub", at: ".isg-profile__tagline svg" },
  "icon/flame": { board: "AppPlayer", at: '.l-stat > .l-ico:has(path[d^="M8.5"])' },
  "icon/hourglass": { board: "AppBrawler?state=preparing", at: ".isg-keycard__state > svg" },
  "icon/info": { board: "AppBrawler", at: ".isg-hero__title > .isg-btn > svg" },
  "icon/loader-circle": { board: "AppPlayerNotFound?state=running", at: '[aria-busy="true"] > svg' },
  "icon/refresh-cw": { board: "AppClub", at: ".isg-refresh svg" },
  "icon/search": { board: "AppHome", at: ".isg-iconswap > svg" },
  "icon/shield": { none: "클럽 불러오기 줄은 시안에 없다" },
  "icon/star": { board: "AppPlayer", at: ".isg-star > svg" },
  "icon/swords": { board: "AppPlayer", at: ".l-stat > .l-ico:has(polyline)" },
  "icon/trophy": { board: "AppSearch?state=preview", at: ".isg-searchdrop__end > svg" },
  "icon/user": { board: "AppSearch?state=tag", at: ".isg-avatar--neutral > svg" },
  "icon/x": { board: "AppMatchups", at: ".isg-dialog__head svg" },

  "brawler-avatar/starting": { board: "AppMeta", at: '.isg-avatar[data-rarity="starting"]' },
  "brawler-avatar/rare": { board: "AppMeta", at: '.isg-avatar[data-rarity="rare"]' },
  "brawler-avatar/super-rare": { board: "AppMeta", at: '.isg-avatar[data-rarity="super-rare"]' },
  "brawler-avatar/epic": { board: "AppMeta", at: '.isg-avatar[data-rarity="epic"]' },
  "brawler-avatar/mythic": { board: "AppMeta", at: '.isg-avatar[data-rarity="mythic"]' },
  "brawler-avatar/legendary": { board: "AppBrawler", at: '.isg-avatar[data-rarity="legendary"]' },
  "brawler-avatar/ultra": { none: "시안에 울트라 전설 브롤러가 없다" },
  "brawler-avatar/initial": { none: "시안의 초상에는 모두 그림이 있다" },
  "brawler-avatar/24": { board: "AppPlayer", at: '.isg-avatar--24[data-rarity="rare"]' },
  "brawler-avatar/fill": { board: "AppHome", at: '.isg-best__card > .isg-avatar[data-rarity="rare"]' },
  "brawler-avatar/column": { board: "AppMap", at: ".isg-maphero__pick > .isg-avatar" },
  "brawler-avatar/pin": { board: "AppMeta", at: ".isg-avatar--pin" },
  "brawler-avatar/pin-initial": { none: "그림이 없는 핀은 접힌 줄 안에만 있어 보이지 않는다" },
  "brawler-avatar/player": { board: "AppRanking", at: ".isg-avatar--neutral" },
  "brawler-avatar/player-initial": { board: "AppRanking", at: ".isg-avatar--neutral:not(:has(img))" },
  "brawler-avatar/player-64": { board: "AppPlayer", at: ".isg-avatar--64" },
  "brawler-avatar/club-64": { board: "AppClub", at: ".isg-avatar--64" },
  "brawler-avatar/club-empty": { none: "시안의 클럽에는 모두 배지가 있다" },

  "tier-badge/S": { board: "AppMeta", at: ".isg-tier--s" },
  "tier-badge/A": { board: "AppMeta", at: ".isg-tier--a" },
  "tier-badge/B": { board: "AppMeta", at: ".isg-tier--b" },
  "tier-badge/C": { board: "AppMeta", at: ".isg-tier--c" },
  "tier-badge/D": { board: "AppMeta", at: ".isg-tier--d" },
  "tier-badge/20": { board: "AppHome", at: ".isg-tier--sm.isg-tier--s" },
  "tier-badge/rank-1": { board: "AppRanking", at: ".isg-rank > .isg-tier--s" },
  "tier-badge/rank-2": { board: "AppRanking", at: ".isg-rank > .isg-tier--a" },
  "tier-badge/rank-3": { board: "AppRanking", at: ".isg-rank > .isg-tier--b" },

  "delta/up": { board: "AppPlayer", at: '.isg-delta--up:text-is("+8")' },
  "delta/down": { board: "AppPlayer", at: '.isg-delta--down:text-is("−6")' },
  "delta/flat": { none: "시안의 전투는 모두 트로피가 오르거나 내린다" },
  "delta/label": { board: "AppPlayer", at: ".isg-recent__title > .isg-delta" },

  "rank-cell/first": { board: "AppRanking", at: ".isg-table__row:nth-child(1) .isg-rank" },
  "rank-cell/up": { board: "AppRanking", at: ".isg-table__row:nth-child(2) .isg-rank" },
  "rank-cell/down": { board: "AppRanking", at: ".isg-table__row:nth-child(4) .isg-rank" },
  "rank-cell/new": { board: "AppRanking", at: ".isg-table__row:nth-child(11) .isg-rank" },

  "chip/text": { board: "AppPlayer", at: '.l-tag:text-is("챌린지")' },
  "chip/image": { board: "AppBrawler", at: ".isg-tag" },

  "mode-tile/icon": { board: "AppBrawler", at: '.isg-mode--tile[data-mode="brawl-hockey"]' },
  "mode-tile/name": { board: "AppPlayer", at: '.isg-mode--tile[data-mode="heist"]', skip: { box: "시안의 칸은 줄에 남는 폭을 다 쓴다" } },
  "mode-tile/other": { none: "시안의 작은 칸은 모두 색을 정한 모드다" },

  "game-image/tint": { none: "시안에서 고른 칸은 그림이 없는 '전체' 다" },

  "game-text/name": { board: "AppBrawler", at: ".isg-hero__name", skip: { box: "앱은 외곽선이 차지할 폭을 정수로 올린다", weight: ONE_WEIGHT } },
  "game-text/name-long": { none: "시안의 폭 412 에서는 제 크기로 든다. 폭 360 의 머리를 parts.spec.ts 가 견준다" },
  "game-text/band": { board: "AppMaps", at: '.isg-mode--band > .label:text-is("젬그랩")', skip: { box: "시안의 이름은 띠에 남는 폭을 다 쓴다", weight: ONE_WEIGHT } },
  "game-text/band-long": { none: "시안의 폭 412 에서는 다 들어간다. 줄어드는 것은 폭 360 의 이벤트 카드다" },

  "highlight-text/name": { board: "AppSearch", at: '.isg-table__title:has-text("콜트장인")', skip: { box: "시안의 이름은 칸의 폭을 다 쓴다" } },
  "highlight-text/tag": { board: "AppSearch?state=tag", at: ".isg-table__sub-text:has(> mark)" },

  "button/primary": { board: "AppHome", at: ".isg-home__form > .isg-btn" },
  "button/primary-icon": { board: "AppError", at: ".isg-btn--primary" },
  "button/primary-profile": { board: "AppClub", at: ".isg-refresh > .isg-btn" },
  "button/secondary-canvas": { board: "AppError", at: ".isg-btn--secondary" },
  "button/secondary-card": { board: "AppClub", at: ".isg-btn--secondary" },
  "button/secondary-float": { board: "AppFeedback?state=sent", at: ".isg-dialog .isg-btn--secondary" },
  "button/text": { board: "AppBrawler", at: '.isg-btn--text:text-is("전체 보기")' },
  "button/text-icon": { board: "AppHome", at: ".isg-home__guide > .isg-btn" },
  "button/busy": { board: "AppPlayerNotFound?state=running", at: '.isg-btn[aria-busy="true"]' },
  "button/busy-no-icon": { board: "AppFeedback?state=sending", at: ".isg-btn--primary" },
  "button/disabled": { board: "AppFeedback?state=empty", at: ".isg-btn--primary" },

  "icon-button/20": { board: "AppMatchups", at: ".isg-dialog__head > .isg-btn" },
  "icon-button/16": { board: "AppClub", at: ".isg-profile__tagline > .isg-btn" },
  "icon-button/failed": { none: "복사에 실패한 2초 동안만 보인다. 시안에 없다" },
  "icon-button/filled": { board: "AppPlayerBrawlers", at: ".isg-filters__dir" },

  "small-link/link": { board: "AppFooter", at: "a[href='#fan-content-policy']" },
  "small-link/spaced": { board: "AppFooter", at: "a[href='#feedback']" },

  "segmented-control/fill": { board: "AppClub", at: ".isg-seg", press: "멤버" },
  "segmented-control/canvas": { board: "AppBrawler", at: '.isg-seg[aria-label="상대 목록"]', press: "어려운 상대" },
  "segmented-control/float": { board: "AppTagGuide?kind=club", at: ".isg-seg", press: "클럽 태그" },

  "filter-chips/battles": { board: "AppPlayer", at: ".isg-chips", press: "전체" },

  "tabs/count": { board: "AppPlayer", at: ".isg-tabs", press: "배틀" },
  "tabs/count-current": { board: "AppPlayerBrawlers", at: ".isg-tabs", press: "브롤러" },
  "tabs/count-waiting": { board: "AppLoadingPlayer", at: ".isg-tabs", press: "배틀" },
  "tabs/count-unknown": { board: "AppPlayerBrawlers?statState=owned-error", at: ".isg-tabs", press: "브롤러" },
  "tabs/four": { board: "AppBrawler", at: ".isg-tabs", press: "개요" },
  "tabs/start": { board: "AppRanking", at: ".isg-tabs", press: "플레이어" },
  "tabs/start-last": { board: "AppSelectLong", at: ".isg-tabs", press: "브롤러별" },

  "page-head/ranking": { board: "AppRanking", at: ".isg-pagehead__text" },

  "search-field/filled": { board: "AppSearch", at: ".isg-search" },
  "search-field/tag": { board: "AppSearch?state=tag", at: ".isg-search" },
  "search-field/empty": { board: "AppMeta", at: ".isg-search" },

  "text-area/empty": writing("empty"),
  "text-area/filled": writing("filled"),
  "text-area/full": { none: "시안에 끝까지 적은 모습이 없다. 칸 안에서 밀리는지 parts.spec.ts 가 본다" },

  "select/canvas": { board: "AppMeta", at: ".isg-select" },
  "select/card": { board: "AppPlayer", at: ".isg-card__head > .isg-select" },
  "select/field": { board: "AppPlayerBrawlers", at: ".isg-filters__sort > .isg-select" },
  "select/open": { board: "AppSelectTier", at: ".isg-menu", press: "티어 구간", find: "float" },
  "select/long": { board: "AppSelectLong", at: ".isg-menu", press: "브롤러", find: "float" },
  "select/long-last": { none: "시안의 긴 목록은 첫 줄을 고른 모습뿐이다", press: "브롤러", find: "float" },

  "stats-filter/list": { board: "AppMeta", at: ".isg-filterbar" },
  "stats-filter/waiting": { board: "AppLoadingMeta", at: ".isg-filterbar" },
  "stats-meta/line": { board: "AppMeta", at: '.l-main-mobile > .caption:has-text("최근 업데이트")' },
  "stats-meta/without-time": { none: "시안의 패치는 모두 목록에 있다" },
  // 시안의 여백은 덩어리의 바깥이라 덩어리만 견준다
  "stats-meta/waiting": { board: "AppLoadingMeta", at: '.l-main-mobile > .isg-skeleton', inside: "> * > *" },

  "metric-description/label": { board: "AppBrawler", at: ".isg-keys__label:has(> .isg-metric-btn)", skip: { box: "시안의 이름은 칸의 폭을 다 쓴다" } },
  "metric-description/open": { board: "AppBrawler", at: ".isg-metric-desc", focus: ".isg-metric-btn", press: "픽률 설명", find: "float" },
  "metric-description/long": { none: "시안은 낱말 사이에서만 꺾고 기기는 글자 사이에서도 꺾어 줄이 다르다", press: "상위 % 설명", find: "float" },

  "card/action": { board: "AppBrawler", at: ".isg-card__head:has(> .isg-btn--text)", skip: { fills: HEAD_ONLY } },
  "card/title-after": { board: "AppBrawler", at: "#maps > .isg-card__head", skip: { fills: HEAD_ONLY } },
  "card/select": { board: "AppPlayer", at: ".isg-card__head:has(> .isg-select)", skip: { fills: HEAD_ONLY } },
  "card/title-long": { none: "시안의 제목은 모두 한 줄에 든다" },
  "card/headless": { board: "AppLoadingPlayer", at: ".isg-card:not(:has(> .isg-card__head))" },
  "card/fold": { board: "AppClub", at: ".isg-card--fold" },
  "card/fold-open": { board: "AppClub", at: ".isg-card--fold", press: "클럽 소개" },

  "skeleton/line": { board: "AppLoadingPlayer", at: '.l-battle__line > .isg-skeleton[style="width: 112px"]' },
  "skeleton/portrait": { board: "AppLoadingMeta", at: ".isg-skeleton--portrait" },
  "skeleton/avatar": { board: "AppLoadingRanking", at: ".isg-skeleton--avatar" },
  "skeleton/fill": { board: "AppLoadingHome", at: ".isg-best__card > .isg-skeleton" },
  "skeleton/button": { board: "AppLoadingPlayer", at: ".isg-refresh > .isg-skeleton" },

  "state-view/offline": { board: "AppOfflineHome", at: ".isg-card" },
  "state-view/error": { board: "AppPlayer?listState=error", at: ".isg-state" },
  "state-view/empty": { board: "AppPlayer?listState=empty", at: ".isg-state" },
  "state-view/no-result": { board: "AppMeta?state=no-match", at: ".isg-state" },
  "state-view/insufficient": { board: "AppBrawler?state=insufficient", at: ".isg-state" },
  "state-view/preparing": { board: "AppMeta?state=no-data", at: ".isg-state" },
  "state-view/unsupported": { board: "AppMap?kind=unsupported", at: ".isg-state" },

  "page-state/error": { board: "AppError", at: ".isg-state" },
  "page-state/offline": { board: "AppOffline", at: ".isg-state" },
  "page-state/update": { board: "AppUpdate", at: ".isg-state" },
  "page-state/not-found": { none: "앱 시안에 없는 주소의 화면이 없다" },
  "page-state/no-record": { board: "AppPlayerNotFound?state=ready", at: ".isg-state" },
  "page-state/running": { board: "AppPlayerNotFound?state=running", at: ".isg-state" },
  "page-state/load-failed": { board: "AppPlayerNotFound?state=failed", at: ".isg-state" },
  "page-state/missing": { board: "AppPlayerNotFound?state=missing", at: ".isg-state" },

  "table/brawler-head": head("AppMeta"),
  "table/brawler-head-busy": head("AppMeta?state=busy"),
  "table/brawler-row": row("AppMeta", ':has-text("콜트")'),
  "table/brawler-detail": { board: "AppMeta?range=ranked", at: ".isg-table__detail > td", press: "콜트 더 보기", find: "row-detail", skip: { fills: ROW_FILLS } },
  "table/brawlers": { none: "머리와 줄을 붙이고, 시안의 줄에 없는 긴 이름과 가장 긴 승률을 둔다" },
  "table/brawler-narrow": { ...row("AppMeta?pick=hidden", ':has-text("콜트")'), inside: "> * > :nth-child(2)" },
  "table/brawler-narrow-detail": { board: "AppMeta?range=ranked&pick=hidden", at: ".isg-table__detail > td", press: "콜트 더 보기", find: "row-detail", skip: { fills: ROW_FILLS } },
  "table/brawler-long-enemies": { none: "시안의 상대는 이름이 짧아 한 줄이다. 두 줄로 꺾여도 누르는 범위가 겹치지 않는다" },
  "table/brawler-waiting": { board: "AppLoadingMeta", at: ".isg-table__row:nth-child(1)", inside: "> * > * > * > *" },
  "table/owned-head": head("AppPlayerBrawlers"),
  "table/owned-row": row("AppPlayerBrawlers", ':has-text("콜트")'),
  "table/owned-all-wins": { none: "시안에 없는 100.0% 를 둔다. 앞 칸이 숫자라 붙어 읽히기 쉽다" },
  "table/owned-dim": row("AppPlayerBrawlers", "[data-dim]"),
  "table/owned-detail": {
    none: "빌드 줄이 누르는 높이라 시안보다 19 높다. 값의 모양은 table/brawler-detail 이, 칸은 item-slots 가 견준다",
    press: "콜트 더 보기",
    find: "row-detail",
  },
  "table/owned-gears": { none: "시안은 기어가 셋이다. 응답은 그 브롤러의 기어를 모두 준다", press: "콜트 더 보기", find: "row-detail" },
  "table/event-open": { board: "AppMap", at: ".isg-table__detail > td", press: "선더 프로그 더 보기", find: "row-detail", skip: { fills: ROW_FILLS } },
  "table/event-ranked-open": { board: "AppMap?range=ranked", at: ".isg-table__detail > td", press: "선더 프로그 더 보기", find: "row-detail", skip: { fills: ROW_FILLS } },
  "table/event-narrow": { none: "시안의 폭에는 픽률의 열이 늘 든다. 픽률이 첫 항목이다", press: "선더 프로그 더 보기", find: "row-detail" },
  "table/ranking-head": head("AppRanking"),
  "table/ranking-first": row("AppRanking", ":nth-child(1)"),
  "table/ranking-second": row("AppRanking", ":nth-child(2)"),
  "table/ranking-new": row("AppRanking", ":nth-child(11)"),
  "table/ranking-club": row("AppRanking?tab=clubs", ":nth-child(2)"),
  "table/ranking-club-narrow": row("AppRanking?tab=clubs&tag=hidden", ":nth-child(2)"),
  "table/ranking-waiting": { board: "AppLoadingRanking", at: ".isg-table__row:nth-child(1)", inside: "> * > * > * > *" },
  "table/member-head": head("AppClub"),
  "table/member-row": row("AppClub", ':has-text("별빛토끼")'),
  "table/member-waiting": { board: "AppLoadingClub", at: ".isg-table__row:nth-child(1)", inside: "> * > * > *" },
  "table/enemy-head": head("AppBrawler", '.isg-table:has(.isg-metric-btn)'),
  "table/enemy-row": row("AppBrawler", ':has-text("선더 프로그")'),
  "table/enemy-seven-digits": { none: "시안에 없는 일곱 자리 전투 수를 둔다. 글자를 키우면 앞 숫자와 겹치기 쉽다" },
  "table/average-rank-head": head("AppMap?kind=rank"),
  "table/average-rank-first": row("AppMap?kind=rank", ":nth-child(1)"),
  "table/average-rank-narrow": { none: "시안의 폭에는 전투의 열이 늘 든다" },
  "table/average-rank-waiting": { board: "AppLoadingMap?kind=rank", at: ".isg-table__row:nth-child(1)", inside: "> * > * > * > *" },

  // 시안의 하단에는 제스처 막대가 있어 내용만 견준다
  "footer/all": { board: "AppFooter", at: "footer > .l-main-mobile", inside: '[data-testid="footer"] > *' },
  // 쓴 것부터 보낸 뒤까지는 parts.spec.ts 가 차례로 견준다
  "feedback/empty": { board: "AppFeedback", at: ".isg-dialog", press: "의견 보내기", find: "dialog" },
  "licenses/all": { none: "시안은 목록의 앞부분만 그린다. 머리와 첫 줄들을 parts.spec.ts 가 견준다", press: "오픈소스 라이선스", find: "dialog" },

  // 창의 자리와 면은 parts.spec.ts 가 따로 잰다
  "dialog/table": { board: "AppMatchups", at: ".isg-dialog", press: "전체 보기", find: "dialog", skip: { fills: ROW_FILLS } },
  "dialog/keyboard": { none: "시안에 자판이 뜬 모습이 없다. 창이 선 자리를 parts.spec.ts 가 본다", press: "의견 보내기", find: "dialog" },

  "home/hero": { board: "AppHome", at: ".isg-home", skip: { room: "시안은 입력 칸이고 앱은 검색 화면으로 가는 링크다" } },
  "home/section": { board: "AppHome", at: ".isg-strip__head", skip: { box: "시안의 머리는 버튼의 여백 12 까지 잰다" } },
  "home/rotation": { board: "AppHome", at: ".isg-nowrail" },
  "home/rotation-few": { none: "시안의 이벤트는 아홉이고 모두 진행 중이다" },
  "home/rotation-long": { none: "시안에 176 을 넘는 이름이 없다" },
  "home/rotation-loading": { board: "AppLoadingHome", at: ".isg-nowrail" },
  "home/top": { board: "AppHome", at: ".isg-best" },
  "home/top-few": { none: "시안은 셋이 다 있다" },
  "home/top-loading": { board: "AppLoadingHome", at: ".isg-best" },

  "event-map/portrait": { board: "AppMaps", at: '.isg-event:has-text("암석 광산") > .isg-event__map' },
  "event-map/square": { board: "AppMaps", at: '.isg-event:has-text("수천 걸음의 여정") > .isg-event__map' },
  "event-map/no-image": { none: "시안의 이벤트에는 모두 맵 그림이 있다" },
  // 경쟁전 맵처럼 남은 시간이 없는 모습이다
  "event-map/ended": { board: "AppMaps", at: '.isg-event:has-text("뜨거운 감자") > .isg-event__map' },

  "event-card/gem-grab": { board: "AppMaps", at: '.isg-event:has-text("암석 광산")', skip: { weight: ONE_WEIGHT } },
  "event-card/no-color": { board: "AppMaps", at: '.isg-event:has-text("역전")', skip: { weight: ONE_WEIGHT } },
  "event-card/ranked": { board: "AppMaps", at: '.isg-event:has-text("뜨거운 감자")', skip: { weight: ONE_WEIGHT } },
  "event-card/long": { none: LONGEST },
  "event-card/waiting": { board: "AppLoadingMaps", at: ".isg-event" },

  "map-hero/result": mapHero("AppMap"),
  "map-hero/rank": mapHero("AppMap?kind=rank"),
  "map-hero/unsupported": mapHero("AppMap?kind=unsupported"),
  "map-hero/empty": mapHero("AppMap?kind=empty"),
  "map-hero/both-tags": { none: "시안에 없는 회색 모드와 가장 긴 값이다" },
  "map-hero/no-image": { none: "시안의 이벤트에는 모두 맵 그림이 있다" },
  "map-hero/waiting": mapHero("AppLoadingMap"),
  "map-hero/rank-waiting": mapHero("AppLoadingMap?kind=rank"),
  "map-hero/unknown": mapHero("AppLoadingMap?kind=unknown"),

  "search-result/brawler": row("AppSearch", ":has(.isg-tier)"),
  "search-result/event": { none: NO_SUCH_RESULT },
  "search-result/player": row("AppSearch", ':has-text("#Y2R8QPL9C")'),
  "search-result/player-rank": { none: "시안은 띄어쓰기까지 글로 잰다. 자리는 parts.spec.ts 가 견준다" },
  "search-result/club": row("AppSearch", ":has(.isg-table__sub-num)"),
  "search-result/club-seven-digits": { none: "시안의 클럽은 여섯 자리까지다. 글자를 키우면 숫자의 칸이 함께 넓어진다" },
  "search-result/club-tag": row("AppSearch?state=tag", ":has(.isg-table__sub-num)"),
  "search-result/load": row("AppSearch?state=tag", ":has(.l-go)"),
  "search-result/error": { none: NO_SUCH_RESULT },
  "search-result/more": { board: "AppSearch", at: ".l-more", skip: { fills: ROW_FILLS } },
  "search-result/more-failed": { none: "시안에 없다" },

  "profile-hero/club": clubHead("AppClub"),
  "profile-hero/club-failed": clubHead("AppClub?renewal=failed"),
  "profile-hero/club-waiting": { board: "AppLoadingClub", at: ".isg-profile", byPlace: RENEWAL_BESIDE },
  "profile-hero/ready": renewal("ready"),
  "profile-hero/running": renewal("running"),
  "profile-hero/done": renewal("done"),
  "profile-hero/delayed": renewal("delayed"),
  "profile-hero/failed": renewal("failed"),
  "profile-hero/none": renewal("none"),
  "profile-hero/unknown": { none: NOT_ON_BOARD },
  "profile-hero/waiting": { none: NOT_ON_BOARD },
  "profile-hero/long": { none: LONGEST },
  "profile-hero/club-long": { none: LONGEST },

  "player-head/found": { board: "AppPlayer", at: ".isg-profile", byPlace: RENEWAL_BESIDE },
  "player-head/no-percentile": { board: "AppPlayer?pctState=none", at: ".isg-profile", byPlace: RENEWAL_BESIDE },
  "player-head/no-ranked": { board: "AppPlayer?rankState=none", at: ".isg-profile", byPlace: RENEWAL_BESIDE },
  "player-head/level": { none: "시안의 플레이어에는 명성이 있다" },
  "player-head/waiting": { board: "AppLoadingPlayer", at: ".isg-profile", byPlace: RENEWAL_BESIDE },
  "player-head/percentile-waiting": { none: "잠깐만 보인다. 높이를 parts.spec.ts 가 본다" },
  "player-head/long": { none: LONGEST },

  "loading-battles/all": { none: "카드가 둘이라 parts.spec.ts 가 하나씩 견준다" },
  "battle-row/victory": battle("하이스트 12분 전"),
  "battle-row/defeat-open": battle("젬그랩 18분 전"),
  "battle-row/ranked-open": { ...battle("브롤볼 25분 전"), skip: { marks: "시안의 랭크 그림은 글자의 밑줄에 얹혀 2.5 위에 있다. 앱은 줄 가운데에 둔다" } },
  "battle-row/solo-open": battle("솔로 쇼다운 31분 전"),
  "battle-row/duo-open": { none: "시안에 듀오가 없다" },
  "battle-row/duel-open": { none: "시안에 듀얼이 없다. 전투 수치가 없는 팀 카드다" },
  "battle-row/longest": { none: "가장 긴 값을 한 줄에 모았다" },
  "recent-summary/all": { board: "AppPlayer", at: '[aria-label="최근 25전투 요약"]' },
  "recent-summary/draws": { none: "시안의 요약에는 무승부가 없다" },
  "mode-win-rates/all": { board: "AppPlayer", at: ".isg-card--fold", press: "모드별 승률" },

  "item-slots/colt": { board: "AppPlayerBrawlers", at: ".isg-items", find: "item-slots", skip: { box: "시안의 줄은 칸의 폭을 다 쓴다" } },
  "role-filter/closed": { board: "AppPlayerBrawlers", at: ".isg-rolefold" },
  "role-filter/open": { board: "AppPlayerBrawlers", at: ".isg-rolefold", press: "전체 역할" },

  "brawler-info/top": { board: "AppBrawlerInfo", at: ".isg-dialog", press: "콜트 정보", find: "dialog" },
  "brawler-info/items": { none: "같은 창을 가젯 · 버피까지 밀어 연 것이다. 놓인 자리를 parts.spec.ts 가 본다", press: "콜트 정보", find: "dialog" },
  "brawler-info/failed": { board: "AppBrawlerInfo?state=failed", at: ".isg-dialog", press: "콜트 정보", find: "dialog" },

  "brawler-hero/colt": { board: "AppBrawler", at: ".isg-hero__card", skip: { fills: HERO_TONE, marks: HERO_TONE, weight: ONE_WEIGHT } },
  "brawler-hero/ultra": { none: "시안에 울트라 전설 브롤러가 없다" },
  "brawler-hero/long": { board: "AppBrawler?who=long", at: ".isg-hero__card", skip: { fills: HERO_TONE, marks: HERO_TONE, weight: ONE_WEIGHT } },
  "brawler-hero/waiting": { board: "AppLoadingBrawler?who=unknown", at: ".isg-hero__card", skip: { fills: HERO_TONE, marks: HERO_TONE } },
  "key-card/trophy": { board: "AppBrawler", at: ".isg-keycard" },
  "key-card/ranked": { board: "AppBrawler?range=ranked", at: ".isg-keycard" },
  "key-card/waiting": { board: "AppLoadingBrawler", at: ".isg-keycard", skip: { fills: "전투 수의 덩어리만 앱의 다른 글 자리처럼 12 로 낮다. 나머지는 parts.spec.ts 가 견준다" } },
  "key-card/insufficient": { board: "AppBrawler?state=insufficient", at: ".isg-keycard" },
  "key-card/preparing": { board: "AppBrawler?state=preparing", at: ".isg-keycard" },
  "key-card/failed": { board: "AppBrawler?state=failed", at: ".isg-keycard" },
  "matchups/enemy": { board: "AppBrawler", at: ".l-mcard", skip: { fills: ROW_FILLS } },
  "matchups/trio": { board: "AppBrawler?combo=three", at: '.l-combo[data-c="three"] > .l-mcard', skip: { fills: ROW_FILLS } },
  // 덩어리는 parts.spec.ts 가 줄마다 견준다
  "matchups/waiting": { board: "AppLoadingBrawler", at: ".l-mcard", skip: { fills: ROW_FILLS } },
  "matchups/insufficient": { board: "AppBrawler?state=insufficient", at: ".l-mcard" },
  "matchup-dialog/trio": { board: "AppMatchups?kind=trio", at: ".isg-dialog", press: "전체 보기", find: "dialog", skip: { fills: ROW_FILLS, weight: "시안의 초상 아래 이름은 600 이고 앱은 보통 굵기다" } },
  "best-events/trophy": { board: "AppBrawler", at: "#maps", skip: { fills: ROW_FILLS } },
  "best-events/ranked": { board: "AppBrawler?range=ranked", at: "#maps", skip: { fills: ROW_FILLS } },
  "best-events/more": { board: "AppBrawler?events=open", at: "#maps", press: "이벤트 2개 더 보기", skip: { fills: ROW_FILLS } },
  // 시안은 패치도 받는 중이라 칩이 없다. 표와 더 보기의 자리를 견주고, 덩어리는 parts.spec.ts 가 줄마다 견준다
  "best-events/waiting": { board: "AppLoadingBrawler?rest=shown", at: "#maps > [aria-busy]", inside: '[data-testid="waiting-events"]', skip: { fills: ROW_FILLS } },
  "build/colt": { board: "AppBrawler", at: "#build" },
  "build/waiting": { board: "AppLoadingBrawler?rest=shown", at: "#build" },
  "top-ranking/open": { board: "AppBrawler", at: "#ranking", press: "콜트 랭킹 TOP 5", skip: { fills: ROW_FILLS } },

  "trophy-distribution/middle": { board: "AppClub?view=dist", at: ".l-view-dist", skip: { fills: "시안의 점선은 가짜 요소라 재지 않는다" } },
  "trophy-distribution/top": { none: ONE_LINE },
  "trophy-distribution/bottom": { none: ONE_LINE },
  "trophy-distribution/waiting": { none: ONE_LINE },

  "tag-guide/player": { board: "AppTagGuide", at: ".isg-dialog", press: "태그 찾는 법", find: "dialog" },
  "tag-guide/club": { board: "AppTagGuide?kind=club", at: ".isg-dialog", press: "태그 찾는 법", find: "dialog" },
  // 복사한 뒤의 그림은 2초만 보여 TagCopyButton.test.tsx 가 본다
  "tag-copy/idle": { board: "AppPlayer", at: ".isg-profile__tagline > .isg-btn" },

  "screen/home": { board: "AppHome", at: ".isg-header", find: "header" },
  // 글과 버튼의 자리는 parts.spec.ts 가 따로 견준다
  "screen/about": { board: "AppAbout", at: ".isg-header", find: "header" },
  // 최근 검색의 줄은 parts.spec.ts 가 따로 견준다. 이벤트의 글과 초상 · 모드 칸의 색이 시안과 다르다
  "screen/search": { board: "AppSearchRecent", at: ".isg-header", find: "header" },
  "screen/search-empty": { board: "AppSearch?state=recent-empty", at: ".isg-searchdrop", find: "search-panel" },
  "screen/search-preview": { board: "AppSearch?state=preview", at: ".isg-searchdrop", find: "search-panel" },
  "screen/search-preview-tag": { none: `시안의 미리보기는 이름을 친 것뿐이다. ${PREVIEW_SIZES}` },
  "screen/search-waiting": { none: `기다리는 모습은 디자인 시스템에만 있다. ${PREVIEW_SIZES}` },
  "screen/search-result": { none: "자리는 parts.spec.ts 가 견준다" },
  "screen/ranking": { board: "AppRanking", at: ".isg-header", find: "header" },
  // 헤더 아래의 자리는 parts.spec.ts 가 따로 견준다
  "screen/club": { board: "AppClub", at: ".isg-header", find: "header" },
  "screen/club-waiting": { board: "AppLoadingClub", at: ".isg-header", find: "header" },
  "screen/club-empty": { none: "시안의 클럽에는 멤버가 있다" },
  // 숨은 헤더의 자리는 parts.spec.ts 가 따로 잰다. 여기서는 그 아래에 붙은 목차를 견준다
  "screen/brawler": { board: "AppScrolled", at: ".l-toc", find: "sticky", scroll: 612 },
  "screen/failure": { none: "상태는 `page-state/error` 에서, 놓인 자리는 parts.spec.ts 가 따로 견준다" },
  // 상태 줄의 띠 아래 전부다. 시안의 상태 줄에는 시각과 아이콘이 있어 뺀다
  "screen/update": { board: "AppUpdate", at: "main", inside: "> * > :last-child" },

  "anchored-overlay/start": { none: ANCHORED, press: "트로피 1,000+", find: "float" },
  "anchored-overlay/end": { none: ANCHORED, press: "승률", find: "float" },
};

/** 누르는 것이 없는 부품. 적지 않은 부품에서 누르는 것을 하나도 찾지 못하면 실패한다. */
export const NOT_PRESSABLE: ReadonlySet<string> = new Set(["text", "icon", "brawler-avatar", "tier-badge", "delta", "rank-cell", "chip", "mode-tile", "game-image", "game-text", "highlight-text", "skeleton", "stats-meta", "loading-battles", "recent-summary", "trophy-distribution", "event-map", "page-head"]);

/** … 로 줄어들어도 되는 글과 까닭. 부품이 아니라 글로 적어 다른 글의 말줄임은 잡는다. 두 글자 이름은 적지 않는다. */
export const ELLIPSIZED: Record<string, string> = {
  "5대5 클린 아웃": "폭 360 인 화면의 이벤트 카드보다 길다",
  "끝없이 펼쳐진 모래 언덕": "이벤트 카드는 폭 176 에서 멈춘다",
  "엘 프리모": "폭 360 에 글자를 키우면 펼친 전투의 네 글자 이름은 줄어든다",
  "다이너마이크": "폭 360 에 글자를 키우면 3인 조합의 창에서 초상 아래의 긴 이름 둘은 함께 줄어든다",
  "· 브롤 연구소": "폭 360 에서 검색 결과의 플레이어는 클럽부터 줄어든다",
  "· 새벽 원정대": "위와 같다",
  "#Y2R8QPL9C · 콜트 연구회": "폭 360 에 글자를 키우면 랭크가 없는 플레이어도 클럽이 줄어든다",
  "마스터 II": "폭 360 에 글자를 키우면 클럽의 자리가 없어지고 랭크까지 줄어든다",
  "전설 III": "위와 같다",
  "#2PQ9L8YV": "폭 360 에 글자를 키우면 검색 결과의 클럽은 태그가 줄고 멤버 수가 남는다",
  "#8LQY2P0RG": "위와 같다",
  "#Q0YL8P2GC": "위와 같다",
  "가나다라마바사아자차카타": "가장 긴 이름은 버튼 옆이나 얼굴 옆에서 끝이 줄어든다",
  "가나다라마바사아자차카타파하": "플레이어 머리의 클럽은 승리의 수 뒤에 남는 자리에서 끝이 줄어든다",
  "플라잉 판타지": "첫 줄이 좁으면 맵 이름부터 줄어든다",
  "핀볼 드림": "위와 같다",
  "바스켓 브롤": "폭 360 에 글자를 키우면 맵 이름의 자리가 없어지고 모드 이름까지 줄어든다",
  "HelloWorld": "폭 360 의 순위 카드는 두 칸 그대로라 긴 이름이 줄어든다",
  "NightOwl": "위와 같다",
  "선더 프로그": "폭 360 의 이벤트 머리에서 초상 아래의 긴 이름은 칸에서 줄어든다",
  "Team Nova KR": "폭 320 이거나 폭 360 에 글자를 키운 랭킹에서 긴 클럽 이름은 끝이 줄어든다",
  "서울 스타즈": "폭 320 에 글자를 키운 랭킹에서는 다섯 글자 클럽 이름도 줄어든다",
  "수천 걸음의 여정": "폭 360 이거나 폭 412 에 글자를 키운 이벤트 카드의 띠보다 길다",
};

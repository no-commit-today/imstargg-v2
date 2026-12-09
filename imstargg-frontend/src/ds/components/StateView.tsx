import type { CSSProperties, ReactNode } from "react";
import clsx from "clsx";
import { Ban, CircleAlert, CircleDashed, Hourglass, Inbox, SearchX, type LucideIcon } from "lucide-react";
import { GameImage } from "./GameImage";

/** 받침이 있으면 '과', 없으면 '와'(README: ‘엘 프리모’와, ‘팽’과). 한글 · 숫자 밖은 '와'. */
function particleWa(word: string): "과" | "와" {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0 ? "과" : "와";
  if (/[0-9]/.test(last)) return "013678".includes(last) ? "과" : "와"; // 영 일 삼 육 칠 팔
  return "와";
}

type InlineState = {
  dataKind: "error" | "empty" | "no-result" | "insufficient" | "preparing" | "unsupported";
  icon: LucideIcon;
  message: string | ((query: string) => string);
};

/** 목록 · 표 자리 상태(README 표의 행). 문구는 해요체 · 마침표 없음. */
const INLINE = {
  "battles-error": { dataKind: "error", icon: CircleAlert, message: "전투 기록을 불러오지 못했어요" },
  "battles-empty": { dataKind: "empty", icon: Inbox, message: "최근 전투 기록이 없어요" },
  "battles-type-empty": { dataKind: "no-result", icon: SearchX, message: "이 유형의 전투가 없어요" },
  "stats-empty": { dataKind: "no-result", icon: SearchX, message: "해당 조건에 통계 데이터가 없어요" },
  "brawler-name-empty": {
    dataKind: "no-result",
    icon: SearchX,
    message: (q) => `‘${q}’${particleWa(q)} 일치하는 브롤러가 없어요`,
  },
  "search-empty": { dataKind: "no-result", icon: SearchX, message: (q) => `‘${q}’ 검색 결과가 없어요` },
  "season-stats-empty": { dataKind: "empty", icon: Inbox, message: "이 시즌 통계 데이터가 없어요" },
  "season-stats-error": { dataKind: "error", icon: CircleAlert, message: "통계를 불러오지 못했어요" },
  insufficient: { dataKind: "insufficient", icon: CircleDashed, message: "데이터가 부족해요" },
  preparing: { dataKind: "preparing", icon: Hourglass, message: "통계를 준비하고 있어요" },
  unsupported: { dataKind: "unsupported", icon: Ban, message: "이 모드는 통계를 제공하지 않아요" },
} satisfies Record<string, InlineState>;

const PIN = {
  sad: "/assets/edgar_sad_pin.png", // 404
  idle: "/assets/otis_pin.png", // 아직 모으지 않음 · 불러오는 중
  phew: "/assets/leon_phew_pin.png", // 불러오기 실패
  facepalm: "/assets/spike_facepalm_pin.png", // 게임에 없는 태그
  error: "/assets/crow_phew_pin.png", // 오류
} as const;

type PageState = {
  dataKind: "not-found" | "no-record" | "error" | "missing";
  pin: string;
  title: string;
  /** 404 코드 줄. */
  code?: boolean;
  /** 태그 줄을 두는 쪽(기록 없음 · 불러오는 중 · 실패). */
  tag?: boolean;
  /**
   * 제목 바뀜을 알리려 제목을 status 안에 둔다(보드: 기록 없음 → 불러오는 중 → 실패 · 게임에 없는 태그가
   * 한 화면에서 바뀐다). 같은 화면의 종류는 모두 달아 바뀌는 동안 status 요소가 그대로 남게 한다.
   */
  live?: boolean;
  /** 상태 줄 기본 문구. */
  status?: string;
};

/** 쪽 전체 상태(README '쪽 전체 상태'). 한 화면에는 늘 같은 핀이다. */
const PAGE = {
  "not-found": { dataKind: "not-found", pin: PIN.sad, title: "페이지를 찾을 수 없어요", code: true },
  "brawler-not-found": { dataKind: "not-found", pin: PIN.sad, title: "브롤러를 찾을 수 없어요", code: true },
  "event-not-found": { dataKind: "not-found", pin: PIN.sad, title: "이벤트를 찾을 수 없어요", code: true },
  "player-not-loaded": { dataKind: "no-record", pin: PIN.idle, title: "플레이어 기록이 아직 없어요", tag: true, live: true },
  "club-not-loaded": { dataKind: "no-record", pin: PIN.idle, title: "클럽 기록이 아직 없어요", tag: true, live: true },
  "player-loading": { dataKind: "no-record", pin: PIN.idle, title: "플레이어 기록이 아직 없어요", tag: true, live: true },
  "club-loading": { dataKind: "no-record", pin: PIN.idle, title: "클럽 기록이 아직 없어요", tag: true, live: true },
  "player-load-failed": {
    dataKind: "error",
    pin: PIN.phew,
    title: "플레이어 기록이 아직 없어요",
    tag: true,
    live: true,
    status: "불러오지 못했어요",
  },
  "club-load-failed": {
    dataKind: "error",
    pin: PIN.phew,
    title: "클럽 기록이 아직 없어요",
    tag: true,
    live: true,
    status: "불러오지 못했어요",
  },
  "player-missing": { dataKind: "missing", pin: PIN.facepalm, title: "게임에 없는 플레이어 태그예요", live: true },
  "club-missing": { dataKind: "missing", pin: PIN.facepalm, title: "게임에 없는 클럽 태그예요", live: true },
  error: { dataKind: "error", pin: PIN.error, title: "문제가 발생했어요" },
} satisfies Record<string, PageState>;

type QueryKind = "brawler-name-empty" | "search-empty";
export type InlineStateKind = keyof typeof INLINE;
export type PageStateKind = keyof typeof PAGE;

type InlineProps = {
  /** 문구를 덮는다. */
  title?: string;
  /** 할 일이 있을 때만 버튼 하나(README 표의 버튼 글자 · 모양은 부르는 쪽이 고른다). */
  actions?: ReactNode;
  className?: string;
};

type PageProps = {
  title?: string;
  /** 상태 줄(`isg-state__status`) 문구를 덮는다. 기본 문구가 없는 종류는 주면 그린다. */
  description?: string;
  /** 플레이어 · 클럽 태그 줄(`isg-state__tag`). 게임에 없는 태그는 태그 줄 대신 검색 칸(children)이다. */
  tag?: string;
  /** 버튼 줄(`isg-state__actions`): 주 버튼 하나 + 보조 '홈으로'. */
  actions?: ReactNode;
  /** 제목 아래 · 버튼 줄 위(게임에 없는 태그의 `isg-state__search` 폼). */
  children?: ReactNode;
  /** 버튼 줄 아래 한 줄('태그 찾는 법' 글자 버튼). */
  footer?: ReactNode;
  className?: string;
};

export type StateViewProps =
  | ({ kind: Exclude<InlineStateKind, QueryKind> } & InlineProps)
  | ({ kind: QueryKind; query: string } & InlineProps)
  | ({ kind: PageStateKind } & PageProps);

function isPage(props: StateViewProps): props is { kind: PageStateKind } & PageProps {
  return props.kind in PAGE;
}

/**
 * 목록 · 표 자리를 그대로 차지하고 지금 상태를 한 줄로 알리는 화면(README StateView).
 * `kind` 가 README 상태 표의 행이다: 문구 · 아이콘 · 핀 · `data-kind` 를 정한다.
 */
export function StateView(props: StateViewProps) {
  if (isPage(props)) return <PageStateView {...props} />;
  const state: InlineState = INLINE[props.kind];
  const Icon = state.icon;
  const message =
    props.title ??
    (typeof state.message === "function" ? state.message("query" in props ? props.query : "") : state.message);
  return (
    <div className={clsx("isg-state", props.className)} data-kind={state.dataKind}>
      <Icon className="isg-icon" aria-hidden="true" />
      <p className="isg-state__msg">{message}</p>
      {props.actions}
    </div>
  );
}

function PageStateView({ kind, title, description, tag, actions, children, footer, className }: { kind: PageStateKind } & PageProps) {
  const state: PageState = PAGE[kind];
  const heading = <h1 className="isg-state__title">{title ?? state.title}</h1>;
  const status = description ?? state.status;
  return (
    <div className={clsx("isg-state", "isg-state--page", className)} data-kind={state.dataKind}>
      <span className="isg-state__art">
        <GameImage src={state.pin} alt="" />
      </span>
      {state.code ? (
        <p className="isg-state__code" aria-hidden="true">
          404
        </p>
      ) : null}
      {state.tag && tag ? <p className="isg-state__tag">{tag}</p> : null}
      {state.live ? <div role="status">{heading}</div> : heading}
      {children}
      {actions ? <div className="isg-state__actions">{actions}</div> : null}
      {status ? (
        <p className="isg-state__status" role="status">
          <CircleAlert className="isg-icon isg-icon--sm" aria-hidden="true" />
          {status}
        </p>
      ) : null}
      {footer ? <div className="isg-state__actions">{footer}</div> : null}
    </div>
  );
}

export type SkeletonProps = {
  /** portrait: 브롤러 초상 칸 폭. avatar: 핀 · 플레이어 아이콘 · 클럽 배지 정사각. 없으면 글 줄 덩어리. */
  shape?: "portrait" | "avatar";
  width?: CSSProperties["width"];
  /** 지연 없는 덩어리(`isg-skeleton--now`): 이미 값이 있던 머리 지표를 조건을 바꿔 다시 받을 때만(DS 결정 D). */
  now?: boolean;
  className?: string;
};

/** 불러오는 중의 `line` 덩어리(300ms 뒤에 보인다, CSS). 감싼 상자에 `aria-busy="true"` 는 화면이 단다. */
export function Skeleton({ shape, width, now, className }: SkeletonProps) {
  return (
    <span
      className={clsx("isg-skeleton", shape && `isg-skeleton--${shape}`, now && "isg-skeleton--now", className)}
      style={width === undefined ? undefined : { width }}
    />
  );
}

import type { ReactNode } from "react";
import clsx from "clsx";
import { GameImage } from "./GameImage";
import { TierBadge, type Tier } from "./TierBadge";

const DASH = "–";

/** 값이 없을 때의 '–'(ink-3). 디자인 시스템에 이 글자색 클래스가 없어 토큰 유틸리티를 쓴다. */
function EmptyValue() {
  return <span className="text-ink-3">{DASH}</span>;
}

export type KeyMetricProps = {
  /** 지표 이름. 짧은 명사구. */
  label: string;
  /**
   * 큰 숫자(서식은 부르는 쪽). null 이면 '–'(ink-3) 이고 작은 줄 · 그림을 비운다 —
   * 최근 전투에서 나온 값이 전투 기록 실패 · 없음일 때(README KeyMetric 규칙).
   */
  value: string | null;
  /** 값 앞 그림(트로피 · 랭크 그림). 꾸밈 그림이라 alt="" 이다. */
  iconUrl?: string | null;
  /** 작은 줄. 칸마다 둘까지, 한 줄씩. 글자 또는 그림이 든 조각(`isg-kpi__sub-icon` + 글자). */
  sub?: ReactNode | readonly ReactNode[];
  className?: string;
};

function isLines(sub: ReactNode | readonly ReactNode[]): sub is readonly ReactNode[] {
  return Array.isArray(sub);
}

/** 노란 P1 띠의 칸(`isg-kpi`). */
export function KeyMetric({ label, value, iconUrl, sub, className }: KeyMetricProps) {
  const subs = value === null ? [] : (isLines(sub) ? sub : [sub]).filter(Boolean);
  return (
    <div className={clsx("isg-kpi", className)}>
      <p className="isg-kpi__label">{label}</p>
      <p className="isg-kpi__value">
        {value === null ? (
          <EmptyValue />
        ) : (
          <>
            <GameImage className="isg-kpi__icon" src={iconUrl} alt="" />
            {value}
          </>
        )}
      </p>
      {subs.slice(0, 2).map((line, i) => (
        <p key={i} className="isg-kpi__sub">
          {line}
        </p>
      ))}
    </div>
  );
}

/** 둘 이상 나란히: 1024 미만은 폭을 나누고, 이상은 한 칸 320px 까지. */
export function KeyMetricGroup({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={clsx("isg-kpi-group", className)}>{children}</div>;
}

/** 색이 이미 있는 화면의 면 띠(`isg-keys`). 칸은 2–4개. */
export function KeyStrip({ children, className }: { children: ReactNode; className?: string }) {
  return <dl className={clsx("isg-keys", className)}>{children}</dl>;
}

export type KeyCellProps = {
  label: string;
  /** null 이면 '–'. */
  value: ReactNode | null;
  /** 보조 줄. 1024 이상에서만 보인다(CSS). */
  sub?: string | null;
};

export function KeyCell({ label, value, sub }: KeyCellProps) {
  return (
    <div className="isg-keys__cell">
      <dt className="isg-keys__label">{label}</dt>
      <dd className="isg-keys__value">{value ?? DASH}</dd>
      {sub ? <dd className="isg-keys__sub">{sub}</dd> : null}
    </div>
  );
}

export type KeyTierCellProps = {
  tier: Tier | null;
  /** 점수 숫자 글자("92.4"). '점'은 부품이 붙인다. */
  points?: string | null;
  label?: string;
};

/** 브롤러 상세(1024 미만) 띠의 첫 칸: TierBadge + 'N점'. */
export function KeyTierCell({ tier, points, label = "티어" }: KeyTierCellProps) {
  return (
    <div className="isg-keys__cell">
      <dt className="isg-keys__label">{label}</dt>
      <dd className="isg-keys__value isg-keys__tier">
        <TierBadge tier={tier} />
        {points ? <span className="isg-keys__score">{points}점</span> : null}
      </dd>
    </div>
  );
}

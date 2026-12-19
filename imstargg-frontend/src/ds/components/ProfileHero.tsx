import type { ReactNode } from "react";
import clsx from "clsx";
import { GameImage } from "./GameImage";

export type ProfileHeroProps = {
  /** 이름(h1). 섹션의 이름이기도 하다. */
  name: string;
  titleId: string;
  /** 얼굴(`BrawlerAvatar` 64). */
  face: ReactNode;
  /** 태그 줄: 태그 · 복사 버튼 · (1024 이상) 클럽 링크나 유형 칩. */
  tagline: ReactNode;
  /** 태그 줄 아래: 클럽의 유형 칩(1024 미만) · 소개(1024 이상). */
  children?: ReactNode;
  /** 경로 줄(클럽, 1024 이상). */
  crumbs?: ReactNode;
  renewal: ReactNode;
  /** 기록 칸들(`ProfileRecord`). 값이 없는 칸은 두지 않는다. */
  records: ReactNode;
  /** 기록 띠 아래 두 줄(플레이어, 1024 미만). */
  lines?: ReactNode;
};

/**
 * 플레이어 · 클럽 상세의 머리(README ProfileHero): 사이트 헤더 색을 잇는 어두운 띠에 누구인지, 띠에 32px 걸친 흰 기록 띠에 숫자를 둔다.
 * 화면 폭을 다 쓰므로 쪽의 내용 묶음(PAGE_CONTENT) 밖, 헤더 바로 아래에 둔다. 띠 안쪽은 `data-theme="dark"` 라 단추 · 칩 · 포커스가 어두운 값으로 풀린다.
 */
export function ProfileHero({ name, titleId, face, tagline, children, crumbs, renewal, records, lines }: ProfileHeroProps) {
  return (
    <section className="isg-profile" aria-labelledby={titleId}>
      <div className="isg-profile__band">
        <div className="isg-profile__inner" data-theme="dark">
          {crumbs}
          <div className="isg-profile__row">
            {face}
            <div className="isg-profile__who">
              <h1 id={titleId} className="isg-profile__name">
                {name}
              </h1>
              <div className="isg-profile__tagline">{tagline}</div>
              {children}
            </div>
            {renewal}
          </div>
        </div>
      </div>
      <div className="isg-profile__inner">
        <dl className="isg-profile__records">{records}</dl>
        {lines ? <div className="isg-profile__lines isg-profile__narrow">{lines}</div> : null}
      </div>
    </section>
  );
}

export type ProfileRecordProps = {
  /** 이름. 짧은 명사구. */
  label: string;
  value: string;
  /** 값 앞 꾸밈 그림(alt=""). */
  iconUrl?: string | null;
  /** 값에 딸린 작은 수('9,250' · '3v3'). `asideWide` 면 1024 이상에만 보인다. */
  aside?: string;
  asideWide?: boolean;
  /** 작은 줄(`ProfileSub`). */
  children?: ReactNode;
  /** 경쟁전 칸: 1024 이상에서 다른 칸의 1.45배 폭이고 그림이 크다. */
  rank?: boolean;
  /** 1024 이상에서만 보이는 칸. */
  wide?: boolean;
};

/** 기록 칸 하나. */
export function ProfileRecord({ label, value, iconUrl, aside, asideWide, children, rank, wide }: ProfileRecordProps) {
  return (
    <div className={clsx("isg-profile__record", rank && "isg-profile__record--rank", wide && "isg-profile__wide")}>
      <dt className="isg-profile__label">{label}</dt>
      <dd className="isg-profile__value">
        <GameImage className={rank ? "isg-profile__rank" : undefined} src={iconUrl} alt="" />
        {value}
        {aside ? <span className={clsx("isg-profile__aside", asideWide && "isg-profile__wide")}>{aside}</span> : null}
      </dd>
      {children}
    </div>
  );
}

/** 기록 칸의 작은 줄. `join` 은 조각(span)들을 1024 이상에서 ' · ' 로 이은 한 줄, 미만에서 한 줄씩으로 둔다. */
export function ProfileSub({ join, narrow, children }: { join?: boolean; narrow?: boolean; children: ReactNode }) {
  return <dd className={clsx("isg-profile__sub", join && "isg-profile__sub--join", narrow && "isg-profile__narrow")}>{children}</dd>;
}

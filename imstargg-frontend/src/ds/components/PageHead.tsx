import type { CSSProperties, ReactNode, Ref } from "react";
import clsx from "clsx";
import { GameImage } from "./GameImage";

/** 목록 머리의 팬 키트 그림. 높이는 1024 이상의 px 이고 폭은 원본 비율을 따른다. */
export type PageHeadArt = { src: string; height: number };

export type PageHeadProps = {
  title: string;
  /** 제목 앞의 32px 그림(랭킹의 순위표, 744 이상). */
  iconUrl?: string;
  /** 여기서 무엇을 볼 수 있는지 한 줄. 끝에 마침표를 찍지 않는다. */
  desc: string;
  /** 전투 수 줄(브롤러 목록, 744 이상). */
  meta?: ReactNode;
  art: readonly PageHeadArt[];
  /** 744 이상에서만 보이는 머리(브롤러 목록). 미만은 제목만 화면 낭독기에 남는다. */
  desktopOnly?: boolean;
  /** 제목. 다시 시도가 성공한 뒤 포커스를 옮길 자리다. */
  titleRef?: Ref<HTMLHeadingElement>;
};

/**
 * 목록 셋(브롤러 · 이벤트 · 랭킹)의 머리(README PageHead). `main` 안 첫 자리, 내용 묶음 밖에 둔다: 744 이상의 띠가 화면 폭을 다 쓴다.
 * 그림은 꾸밈이고 744 미만에서는 보이지 않으므로 받지도 않는다(lazy). 이상에서는 첫 화면의 가장 큰 그림이라 그 폭에서만 미리 받는다.
 */
export function PageHead({ title, iconUrl, desc, meta, art, desktopOnly, titleRef }: PageHeadProps) {
  return (
    <header className={clsx("isg-pagehead", desktopOnly && "isg-pagehead--desktop")}>
      {art.map(({ src }) => (
        <link key={src} rel="preload" as="image" href={src} media="(min-width: 744px)" />
      ))}
      <div className="isg-pagehead__in">
        <div className="isg-pagehead__text">
          <h1 ref={titleRef} className="isg-page-title">
            {iconUrl ? <GameImage className="isg-pagehead__icon" src={iconUrl} alt="" /> : null}
            {title}
          </h1>
          <p className="isg-pagehead__desc data">{desc}</p>
          {meta ? <p className="isg-pagehead__meta">{meta}</p> : null}
        </div>
        <div className="isg-pagehead__art" aria-hidden="true">
          {art.map(({ src, height }) => (
            <GameImage key={src} src={src} alt="" style={{ "--h": `${height}px` } as CSSProperties} />
          ))}
        </div>
      </div>
    </header>
  );
}

/** 절 제목과 짧은 설명 한 줄(이벤트 목록의 두 묶음). 한 줄에 들지 않으면 설명이 제목 아래로 내려간다. */
export function SectionHead({ id, title, desc }: { id?: string; title: string; desc: string }) {
  return (
    <div className="isg-sectionhead">
      <h2 id={id}>{title}</h2>
      <p>{desc}</p>
    </div>
  );
}

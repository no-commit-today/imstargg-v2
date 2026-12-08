"use client";

import type { ComponentPropsWithoutRef, ReactNode } from "react";
import clsx from "clsx";
import { useImageFallback } from "./GameImage";
import type { Rarity } from "./RarityLabel";
import { UltraCells } from "./UltraCells";

/** 클럽 배지가 없거나 깨질 때의 고정 클럽 그림(develop 의 대체 그림). */
export const CLUB_FALLBACK_SRC = "/assets/icon_club_league_masters.webp";

type Base = Omit<ComponentPropsWithoutRef<"span">, "children" | "role"> & {
  name: string;
  imageUrl?: string | null;
  /** 칸 높이. 없으면 기본(1024 미만 32 · 이상 36px). 핀은 24 와 기본만. */
  size?: 24 | 64;
  /** 이름이 옆에 보이는 자리(표 · 검색 줄): 그림은 alt="", 첫 글자 판에도 이름표를 달지 않는다. */
  decorative?: boolean;
};

export type BrawlerAvatarProps = Base &
  (
    | { kind?: "portrait"; rarity: Rarity | null }
    /** pin: 행에 덧붙는 브롤러 묶음. player · club: 중립 바탕 정사각(`isg-avatar--neutral`). */
    | { kind: "pin" | "player" | "club"; rarity?: never }
  );

function initialOf(name: string) {
  return Array.from(name.trim())[0] ?? "";
}

/**
 * 브롤러 얼굴 자리(README BrawlerAvatar). 초상은 희귀도 바탕에 첫 글자를 먼저 깔고 그림을 얹는다.
 * 그림이 없거나 깨지면 img 를 빼서 첫 글자(클럽은 고정 클럽 그림)를 드러내고 루트가 이름표를 단다.
 */
export function BrawlerAvatar(props: BrawlerAvatarProps) {
  const { name, imageUrl, size, decorative, kind = "portrait", rarity, className, ...rest } = props;
  const { src, imgProps } = useImageFallback(imageUrl, kind === "club" ? CLUB_FALLBACK_SRC : null);

  const initial = (
    <span className="isg-avatar__initial" aria-hidden="true">
      {initialOf(name)}
    </span>
  );
  const img = src ? (
    // eslint-disable-next-line @next/next/no-img-element -- 게임 그림은 onError 로 빼야 해서 네이티브 img(설계 4절 · DS 문서)
    <img
      {...imgProps}
      className="isg-avatar__img"
      loading="lazy"
      decoding="async"
      src={src}
      alt={decorative ? "" : name}
    />
  ) : null;

  let children: ReactNode;
  if (kind === "pin") children = img ?? initial;
  else if (kind === "club") children = img;
  else
    children = (
      <>
        {kind === "portrait" && rarity === "ultra" ? (
          <UltraCells cols={size === 64 ? 6 : 4} rows={size === 64 ? 5 : 3} />
        ) : null}
        {initial}
        {img}
      </>
    );

  const labelled = !img && !decorative;
  return (
    <span
      {...rest}
      className={clsx(
        "isg-avatar",
        size && `isg-avatar--${size}`,
        kind === "pin" && "isg-avatar--pin",
        (kind === "player" || kind === "club") && "isg-avatar--neutral",
        className,
      )}
      data-rarity={kind === "portrait" && rarity ? rarity : undefined}
      role={labelled ? "img" : undefined}
      aria-label={labelled ? name : rest["aria-label"]}
    >
      {children}
    </span>
  );
}

/** 셋을 나란히 둘 때의 묶음. 옆에 이름을 쉼표로 이어 쓰는 것은 화면이 한다. */
export function AvatarGroup({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={clsx("isg-avatar-group", className)}>{children}</span>;
}

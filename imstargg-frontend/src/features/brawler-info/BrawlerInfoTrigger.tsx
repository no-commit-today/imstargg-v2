"use client";

import { Fragment, useMemo, useState, type ReactElement, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  BrawlerInfoDescription,
  BrawlerInfoItem,
  BrawlerInfoPart,
  BrawlerInfoPopover,
  BrawlerInfoFigures,
  Skeleton,
} from "@/ds/components";
import { brawlerQueries } from "@/domains/brawler/queries";
import { UNKNOWN, toBrawlerInfo, type BrawlerInfo, type InfoBuffy, type InfoSentence } from "@/domains/brawler/info";
import type { BrawlerItems } from "@/domains/brawler/model";

export type BrawlerInfoTriggerProps = {
  brawlerId: number | string;
  /** 정보 창 머리의 이름(받기 전에도 보인다). */
  name: string;
  /** 여는 버튼(머리의 정보 아이콘 버튼 또는 `ItemSlotsButton`). */
  trigger: ReactElement;
  /** 머리의 얼굴(BrawlerAvatar 기본 크기). */
  avatar?: ReactNode;
  /** 아이템 칸 줄로 열 때: 가젯 · 버피 부분이 보이게 민다. */
  revealItems?: boolean;
  /** 가젯 · 스타파워 이름과 그림. 주면 브롤러 상세를 따로 받지 않는다. */
  items?: BrawlerItems;
};

/**
 * 브롤러 정보 창 여는 자리. 처음 열 때 `brawlerQueries.info(id)` 를 받아 BrawlerInfoPopover 에 넘긴다.
 * 열기 전에는 요청하지 않고, 다시 열면 캐시를 쓴다. 아이템 이름은 `items` 를 받거나 브롤러 상세에서 읽는다.
 */
export function BrawlerInfoTrigger({ brawlerId, name, trigger, avatar, revealItems, items }: BrawlerInfoTriggerProps) {
  const [opened, setOpened] = useState(false);
  const info = useQuery({ ...brawlerQueries.info(brawlerId), enabled: opened });
  const detail = useQuery({ ...brawlerQueries.detail(brawlerId), enabled: opened && !items });
  const document = useMemo(() => (info.data === undefined ? undefined : toBrawlerInfo(info.data)), [info.data]);
  const itemNames = items ?? detail.data?.items ?? null;

  let body: ReactNode;
  if (info.isError || document === null) {
    body = <p className="isg-popover__desc">정보를 불러오지 못했어요</p>;
  } else if (!document) {
    body = (
      <div aria-busy="true">
        <Skeleton />
      </div>
    );
  } else {
    body = <InfoBody info={document} items={itemNames} reveal={revealItems} />;
  }

  return (
    <BrawlerInfoPopover
      trigger={trigger}
      name={name}
      level={document ? `Lv.${document.level}` : undefined}
      avatar={avatar}
      onOpenChange={(open) => {
        if (open) setOpened(true);
      }}
    >
      {body}
    </BrawlerInfoPopover>
  );
}

function Sentence({ sentence }: { sentence: InfoSentence }) {
  return (
    <>
      {sentence.texts.map((t, i) => (t.emphasis || t.value ? <strong key={i}>{t.text}</strong> : <Fragment key={i}>{t.text}</Fragment>))}
    </>
  );
}

function figureValue(value: string): string | null {
  return value === UNKNOWN ? null : value;
}

/** 수는 천 단위 쉼표, 단계 낱말은 그대로, 모르면 null. */
function formatFigure(value: string): string | null {
  if (value === UNKNOWN) return null;
  return /^-?\d+$/.test(value) ? Number(value).toLocaleString("ko-KR") : value;
}

function seconds(value: string | null, label: string): string | undefined {
  return value && value !== UNKNOWN ? `${label} ${value}초` : undefined;
}

function Buffy({ buffy }: { buffy: InfoBuffy }) {
  const meta = [seconds(buffy.cooldown, "재사용 대기"), seconds(buffy.duration, "지속")].filter(Boolean).join(" · ");
  if (!buffy.description && !buffy.difference) return null;
  return (
    <>
      <BrawlerInfoItem imageUrl={null} name="버피" meta={meta || undefined} />
      {buffy.description ? (
        <BrawlerInfoDescription>
          <Sentence sentence={buffy.description} />
        </BrawlerInfoDescription>
      ) : null}
      {buffy.difference ? (
        <BrawlerInfoDescription>
          <Sentence sentence={buffy.difference} />
        </BrawlerInfoDescription>
      ) : null}
    </>
  );
}

function ItemEntry({
  imageUrl,
  name,
  meta,
  description,
  buffy,
}: {
  imageUrl: string | null;
  name: string;
  meta?: string;
  description: InfoSentence | null;
  buffy: InfoBuffy | null;
}) {
  return (
    <>
      <BrawlerInfoItem imageUrl={imageUrl} name={name} meta={meta} />
      {description ? (
        <BrawlerInfoDescription>
          <Sentence sentence={description} />
        </BrawlerInfoDescription>
      ) : null}
      {buffy ? <Buffy buffy={buffy} /> : null}
    </>
  );
}

function InfoBody({ info, items, reveal }: { info: BrawlerInfo; items: BrawlerItems | null; reveal?: boolean }) {
  const skills = [
    { skill: info.attack, mark: "/assets/icon_info_attack.png", fallback: "일반 공격" },
    { skill: info.super, mark: "/assets/icon_info_super.png", fallback: "특수 공격" },
  ].filter((s) => s.skill !== null);

  const itemEntries: ReactNode[] = [];
  for (const g of items?.gadgets ?? []) {
    const doc = info.gadgets[g.id];
    if (!doc) continue;
    itemEntries.push(
      <ItemEntry
        key={`g${g.id}`}
        imageUrl={g.imageUrl}
        name={g.name}
        meta={seconds(doc.cooldown, "재사용 대기")}
        description={doc.description}
        buffy={doc.buffy}
      />,
    );
  }
  for (const s of items?.starPowers ?? []) {
    const doc = info.starPowers[s.id];
    if (!doc) continue;
    itemEntries.push(
      <ItemEntry key={`s${s.id}`} imageUrl={s.imageUrl} name={s.name} description={doc.description} buffy={doc.buffy} />,
    );
  }
  const hc = info.hyperCharge;
  if (hc && items?.hyperCharge) {
    itemEntries.push(
      <ItemEntry
        key="hc"
        imageUrl={items.hyperCharge.imageUrl}
        name={items.hyperCharge.name}
        meta={seconds(hc.duration, "지속")}
        description={hc.description}
        buffy={hc.buffy}
      />,
    );
  }

  return (
    <>
      {info.description ? (
        <BrawlerInfoDescription>
          <Sentence sentence={info.description} />
        </BrawlerInfoDescription>
      ) : null}
      <BrawlerInfoFigures
        items={[
          { label: "체력", value: formatFigure(info.health) },
          { label: "이동 속도", value: formatFigure(info.movementSpeed) },
        ]}
      />
      {skills.length > 0 ? (
        <BrawlerInfoPart label="일반 · 특수 공격">
          {skills.map(({ skill, mark, fallback }) => (
            <Fragment key={mark}>
              <BrawlerInfoItem imageUrl={mark} name={skill && skill.name !== UNKNOWN ? skill.name : fallback} mark />
              {skill?.description ? (
                <BrawlerInfoDescription>
                  <Sentence sentence={skill.description} />
                </BrawlerInfoDescription>
              ) : null}
              {skill && skill.figures.length > 0 ? (
                <BrawlerInfoFigures items={skill.figures.map((f) => ({ label: f.name, value: figureValue(f.value) }))} />
              ) : null}
            </Fragment>
          ))}
        </BrawlerInfoPart>
      ) : null}
      {itemEntries.length > 0 ? (
        <BrawlerInfoPart label="가젯 · 버피" reveal={reveal}>
          {itemEntries}
        </BrawlerInfoPart>
      ) : null}
    </>
  );
}

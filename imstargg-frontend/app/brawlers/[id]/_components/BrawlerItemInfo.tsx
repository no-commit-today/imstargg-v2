import {
  UNKNOWN,
  type BrawlerInfo,
  type InfoGadget,
  type InfoHyperCharge,
  type InfoSentence,
  type InfoStarPower,
} from "@/domains/brawler/info";
import type { BrawlerDisplayItem } from "@/domains/statistics/itemOwnership";
import type { BrawlerItems } from "@/domains/brawler/model";
import { InfoPanel } from "./BrawlerInfoIcons";
import { BrawlerInfoSentence } from "./BrawlerInfoSentence";

export type ItemInfo =
  | { type: "gadget"; name: string; gadget: InfoGadget }
  | { type: "starPower"; name: string; starPower: InfoStarPower }
  | { type: "hyperCharge"; name: string; hyperCharge: InfoHyperCharge }
  | { type: "buffy"; entries: { name: string; difference: InfoSentence }[] };

/**
 * 카드의 창에 그릴 것. 문서에 그 아이템이 없거나 그릴 것이 없으면 null 이다.
 * 이름은 아이템 응답에서 오고, 버피 카드는 아이템 응답의 아이템만 문서에서 찾는다.
 */
export function itemInfo(
  info: BrawlerInfo | null,
  item: BrawlerDisplayItem,
  items: BrawlerItems,
): ItemInfo | null {
  if (!info) return null;
  switch (item.kind) {
    case "gadget": {
      const gadget = item.id === undefined ? undefined : info.gadgets[item.id];
      return gadget ? { type: "gadget", name: item.name, gadget } : null;
    }
    case "starPower": {
      const starPower = item.id === undefined ? undefined : info.starPowers[item.id];
      if (!starPower || (!starPower.description && !starPower.buffy?.difference)) return null;
      return { type: "starPower", name: item.name, starPower };
    }
    case "hyperCharge": {
      const hyperCharge = info.hyperCharge;
      if (!hyperCharge || hyperCharge.id !== item.id) return null;
      return { type: "hyperCharge", name: item.name, hyperCharge };
    }
    case "buffy": {
      const entries = buffyEntries(info, item.buffyType, items);
      return entries.length > 0 ? { type: "buffy", entries } : null;
    }
    case "gear":
      return null;
  }
}

function buffyEntries(info: BrawlerInfo, buffyType: string | undefined, items: BrawlerItems) {
  const entries: { name: string; difference: InfoSentence }[] = [];
  function add(name: string, difference: InfoSentence | null | undefined) {
    if (difference) entries.push({ name, difference });
  }
  switch (buffyType) {
    case "GADGET":
      for (const gadget of items.gadgets) add(gadget.name, info.gadgets[gadget.id]?.buffy?.difference);
      break;
    case "STAR_POWER":
      for (const starPower of items.starPowers) {
        add(starPower.name, info.starPowers[starPower.id]?.buffy?.difference);
      }
      break;
    case "HYPER_CHARGE":
      if (items.hyperCharge && info.hyperCharge?.id === items.hyperCharge.id) {
        add(items.hyperCharge.name, info.hyperCharge.buffy?.difference);
      }
      break;
  }
  return entries;
}

/** 버피 줄의 값은 버피의 값을 알고 그것이 기본의 글과 다를 때만 적는다. */
function buffyValue(value: string | null, base: string): string | null {
  return value === null || value === UNKNOWN || value === base ? null : value;
}

/** 아이템 카드의 창 안의 내용 */
export function BrawlerItemInfo({ itemInfo, level }: { itemInfo: ItemInfo; level: number }) {
  switch (itemInfo.type) {
    case "gadget": {
      const { description, cooldown, buffy } = itemInfo.gadget;
      const buffyCooldown = buffy && buffyValue(buffy.cooldown, cooldown);
      return (
        <InfoPanel level={level} name={itemInfo.name}>
          <FigureLine text={`재사용 대기 ${cooldown}초`} />
          {description && <BrawlerInfoSentence sentence={description} />}
          <BuffyLine
            difference={buffy?.difference ?? null}
            figure={buffyCooldown ? `재사용 대기 ${buffyCooldown}초` : null}
          />
        </InfoPanel>
      );
    }
    case "starPower": {
      const { description, buffy } = itemInfo.starPower;
      const hasValue = description?.hasValue === true || buffy?.difference?.hasValue === true;
      return (
        <InfoPanel level={hasValue ? level : null} name={itemInfo.name}>
          {description && <BrawlerInfoSentence sentence={description} />}
          <BuffyLine difference={buffy?.difference ?? null} figure={null} />
        </InfoPanel>
      );
    }
    case "hyperCharge": {
      const { description, duration, speedPercent, damagePercent, shieldPercent, buffy } =
        itemInfo.hyperCharge;
      const buffyDuration = buffy && buffyValue(buffy.duration, duration);
      return (
        <InfoPanel level={level} name={itemInfo.name}>
          {description && <BrawlerInfoSentence sentence={description} />}
          <div className="flex flex-col gap-1">
            <FigureLine text={`지속 시간 ${duration}초`} />
            <FigureLine text={`속도 +${speedPercent}%`} />
            <FigureLine text={`피해량 +${damagePercent}%`} />
            <FigureLine text={`보호막 +${shieldPercent}%`} />
          </div>
          <BuffyLine
            difference={buffy?.difference ?? null}
            figure={buffyDuration ? `지속 시간 ${buffyDuration}초` : null}
          />
        </InfoPanel>
      );
    }
    case "buffy": {
      const hasValue = itemInfo.entries.some((entry) => entry.difference.hasValue);
      return (
        <InfoPanel level={hasValue ? level : null}>
          {itemInfo.entries.map((entry, index) => (
            <div key={index} className="flex flex-col gap-1">
              <p className="font-bold">{entry.name}</p>
              <BrawlerInfoSentence sentence={entry.difference} />
            </div>
          ))}
        </InfoPanel>
      );
    }
  }
}

/** 수치 줄. 값이 글 안에 들어 있어 줄째 굵게 그린다. */
function FigureLine({ text }: { text: string }) {
  return <p className="font-bold text-foreground">{text}</p>;
}

/** 버피가 적용됐을 때 달라지는 것. 그릴 것이 없으면 줄을 두지 않는다. */
function BuffyLine({
  difference,
  figure,
}: {
  difference: InfoSentence | null;
  figure: string | null;
}) {
  if (!difference && !figure) return null;
  return (
    <div className="flex flex-col gap-1 border-t border-border pt-2">
      <p className="text-xs font-bold text-muted-foreground">버피</p>
      {difference && <BrawlerInfoSentence sentence={difference} />}
      {figure && <FigureLine text={figure} />}
    </div>
  );
}

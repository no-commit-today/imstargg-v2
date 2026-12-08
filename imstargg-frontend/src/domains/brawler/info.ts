/**
 * 브롤러 정보 문서(`GET /v1/brawlers/{id}/info`)의 화면 모델.
 * 문서는 백엔드가 속을 확인하지 않고 내려 주므로 `unknown` 에서 읽고, 던지지 않는다.
 * 모르는 판이거나 객체가 아니면 문서 전체를 버리고(null), 깨진 자리는 그 자리만 비운다.
 */

export type InfoText = { text: string; emphasis: boolean; value: boolean };
export type InfoSentence = { texts: InfoText[]; hasValue: boolean };
export type InfoFigure = { name: string; value: string }; // 모르는 값은 "?"
export type InfoBuffy = {
  description: InfoSentence | null;
  difference: InfoSentence | null;
  cooldown: string | null;
  duration: string | null;
};
export type InfoSkill = { name: string; description: InfoSentence | null; figures: InfoFigure[] };
export type InfoGadget = { description: InfoSentence | null; cooldown: string; buffy: InfoBuffy | null };
export type InfoStarPower = { description: InfoSentence | null; buffy: InfoBuffy | null };
export type InfoHyperCharge = {
  description: InfoSentence | null;
  duration: string;
  speedPercent: string;
  damagePercent: string;
  shieldPercent: string;
  buffy: InfoBuffy | null;
};
export type BrawlerInfo = {
  level: number;
  description: InfoSentence | null;
  health: string;
  movementSpeed: string;
  attack: InfoSkill | null;
  super: InfoSkill | null;
  gadgets: Record<number, InfoGadget>;
  starPowers: Record<number, InfoStarPower>;
  hyperCharge: (InfoHyperCharge & { id: number }) | null;
};

const DOCUMENT_VERSION = 1;
/** 모르는 값의 표시 */
export const UNKNOWN = "?";

type Json = Record<string, unknown>;

export function toBrawlerInfo(response: unknown): BrawlerInfo | null {
  const document = asObject(response);
  if (!document || document.documentVersion !== DOCUMENT_VERSION) return null;
  // 겉의 키라 백엔드가 확인한다. 그래도 수가 아니면 모르는 모양이라 문서 전체를 버린다.
  if (typeof document.level !== "number") return null;
  return {
    level: document.level,
    description: toSentence(document.description),
    health: toFigureValue(document.health),
    movementSpeed: toFigureValue(document.movementSpeed),
    attack: toSkill(document.attack),
    super: toSkill(document.super),
    gadgets: toItems(document.gadgets, toGadget),
    starPowers: toItems(document.starPowers, toStarPower),
    hyperCharge: toHyperCharge(document.hyperCharge),
  };
}

function asObject(value: unknown): Json | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Json)
    : null;
}

/** 수는 그대로 글로, 단계 낱말은 한국어 → 영어 순으로, 그 밖은 모름("?")이다. */
function toFigureValue(value: unknown): string {
  if (typeof value === "number") return String(value);
  return toWord(value);
}

function toWord(value: unknown): string {
  const messages = asObject(value);
  if (!messages) return UNKNOWN;
  if (typeof messages.ko === "string") return messages.ko;
  if (typeof messages.en === "string") return messages.en;
  return UNKNOWN;
}

/** 아이템 자리의 초·퍼센트. 키가 없어도 모름이다. */
function toNumberText(value: unknown): string {
  return typeof value === "number" ? String(value) : UNKNOWN;
}

/** 버피 자리의 초. 키가 없으면 그 값이 없는 아이템이라 null, 있는데 수가 아니면 모름이다. */
function toOptionalNumberText(object: Json, key: string): string | null {
  return key in object ? toNumberText(object[key]) : null;
}

/** 한국어 토막을 쓰고, 그릴 토막이 없으면 영어다. 둘 다 없으면 문장이 없는 것(null)이다. */
function toSentence(value: unknown): InfoSentence | null {
  const sentence = asObject(value);
  const segments = asObject(sentence?.segments);
  if (!sentence || !segments) return null;
  const values = asObject(sentence.values) ?? {};
  for (const language of ["ko", "en"] as const) {
    const texts = toTexts(segments[language], values);
    if (texts.length > 0) return { texts, hasValue: texts.some((t) => t.value) };
  }
  return null;
}

function toTexts(value: unknown, values: Json): InfoText[] {
  const texts: InfoText[] = [];
  for (const item of Array.isArray(value) ? value : []) {
    const text = toText(item, values);
    if (text) texts.push(text);
  }
  return texts;
}

function toText(value: unknown, values: Json): InfoText | null {
  const segment = asObject(value);
  if (!segment) return null;
  const emphasis = segment.emphasis === true;
  if (typeof segment.text === "string") return { text: segment.text, emphasis, value: false };
  if (typeof segment.placeholder === "string") {
    const known = Object.hasOwn(values, segment.placeholder) ? values[segment.placeholder] : null;
    return { text: toNumberText(known), emphasis, value: true };
  }
  return null;
}

function toSkill(value: unknown): InfoSkill | null {
  const skill = asObject(value);
  if (!skill) return null;
  const figures: InfoFigure[] = [];
  for (const item of Array.isArray(skill.figures) ? skill.figures : []) {
    const figure = asObject(item);
    if (figure) figures.push({ name: toWord(figure.name), value: toFigureValue(figure.value) });
  }
  return { name: toWord(skill.name), description: toSentence(skill.description), figures };
}

function toBuffy(value: unknown): InfoBuffy | null {
  const buffy = asObject(value);
  if (!buffy) return null;
  return {
    description: toSentence(buffy.description),
    difference: toSentence(buffy.difference),
    cooldown: toOptionalNumberText(buffy, "cooldown"),
    duration: toOptionalNumberText(buffy, "duration"),
  };
}

/** 아이템 목록을 brawlStarsId 로 찾게 한다. 목록이 아니면 비고, id 가 없는 항목은 건너뛴다. */
function toItems<T>(value: unknown, toItem: (item: Json) => T): Record<number, T> {
  const items: Record<number, T> = {};
  if (!Array.isArray(value)) return items;
  for (const entry of value) {
    const item = asObject(entry);
    if (item && typeof item.brawlStarsId === "number") items[item.brawlStarsId] = toItem(item);
  }
  return items;
}

function toGadget(gadget: Json): InfoGadget {
  return {
    description: toSentence(gadget.description),
    cooldown: toNumberText(gadget.cooldown),
    buffy: toBuffy(gadget.buffy),
  };
}

function toStarPower(starPower: Json): InfoStarPower {
  return { description: toSentence(starPower.description), buffy: toBuffy(starPower.buffy) };
}

function toHyperCharge(value: unknown): (InfoHyperCharge & { id: number }) | null {
  const hyperCharge = asObject(value);
  if (!hyperCharge || typeof hyperCharge.brawlStarsId !== "number") return null;
  return {
    id: hyperCharge.brawlStarsId,
    description: toSentence(hyperCharge.description),
    duration: toNumberText(hyperCharge.duration),
    speedPercent: toNumberText(hyperCharge.speedPercent),
    damagePercent: toNumberText(hyperCharge.damagePercent),
    shieldPercent: toNumberText(hyperCharge.shieldPercent),
    buffy: toBuffy(hyperCharge.buffy),
  };
}

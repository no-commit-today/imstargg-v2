import type { Skip } from "./boards";
import type { Measured } from "./measure";

/** 자리와 크기의 허용 오차(px). 같은 글꼴을 같은 브라우저가 그리므로 반 픽셀이면 넉넉하다. 나머지 값은 같아야 한다. */
const TOLERANCE = 0.5;
const LENGTHS = new Set(["x", "y", "width", "height", "room", "baseline", "radius"]);

/** 이 안에서 이어지는 글은 한 줄의 글로 본다. 띄어쓰기는 12 크기에서 3, 가운뎃점 앞뒤의 틈은 넓어야 4 다. */
const JOIN_GAP = 5;

/**
 * 같은 밑줄에서 gap 안에 이어지는 같은 모양의 글을 하나로 붙이고 빈칸을 뺀다.
 * 앱은 작은 줄을 가운뎃점에서만 꺾으려고 조각마다 나눠 그린다.
 */
function joinTexts(texts: Measured["texts"], gap: number): Measured["texts"] {
  const out: Measured["texts"] = [];
  for (const { text, ...rest } of texts) {
    const next = { text: text.replace(/\s/g, ""), ...rest };
    const last = out.at(-1);
    const apart = last ? next.x - (last.x + last.width) : Infinity;
    const alike = last && (["size", "weight", "color", "opacity"] as const).every((name) => last[name] === next[name]);
    if (alike && Math.abs(last.baseline - next.baseline) <= TOLERANCE && Math.abs(apart) <= gap) {
      out[out.length - 1] = { ...last, text: last.text + next.text, width: next.x + next.width - last.x };
    } else out.push(next);
  }
  return out;
}

/** 시안의 섞은 색(color-mix)은 `color(srgb …)` 로 나온다. 크로미움이 여섯 자리에서 잘라 적어, 247.5 가 247 이 되지 않게 조금 올려 반올림한다. */
const toRgb = (color: string) =>
  color.replace(/color\(srgb ([\d. ]+?)(?: \/ ([\d.]+))?\)/g, (_, parts: string, alpha?: string) => {
    const rgb = parts.split(" ").map((part) => Math.round(Number(part) * 255 + 0.01)).join(", ");
    return alpha ? `rgba(${rgb}, ${alpha})` : `rgb(${rgb})`;
  });

/** 같은 모습을 다르게 적은 것을 맞춘다. 시안은 한 글의 사이에 읽기 전용 글자를 끼워 둘로 가른다. */
function normalize({ fills, texts, marks, ...size }: Measured): Measured {
  const paint = <T extends { color: string }>(items: T[]) => items.map((item) => ({ ...item, color: toRgb(item.color) }));
  return { ...size, fills: paint(fills), texts: joinTexts(paint(texts), 1), marks: paint(marks) };
}

/** 위에서 아래로, 같은 높이면 왼쪽에서 오른쪽으로 늘어놓는다. 반 픽셀이 안 되는 높이의 차이로 차례가 바뀌지 않게 반올림한다. */
function inPlace({ fills, texts, marks, ...size }: Measured): Measured {
  const order = <T extends { x: number }>(items: T[], topOf: (item: T) => number) =>
    items.toSorted((one, other) => Math.round(topOf(one)) - Math.round(topOf(other)) || one.x - other.x);
  return { ...size, fills: order(fills, ({ y }) => y), texts: joinTexts(order(texts, ({ baseline }) => baseline), JOIN_GAP), marks: order(marks, ({ y }) => y) };
}

/** 다른 것을 한 줄씩 낸다. 없으면 빈 배열. `byPlace` 면 그린 차례를 보지 않고 자리대로 늘어놓고 견준다. */
export function differences(design: Measured, mobile: Measured, skip: Skip = {}, byPlace = false): string[] {
  [design, mobile] = [normalize(design), normalize(mobile)];
  if (byPlace) [design, mobile] = [inPlace(design), inPlace(mobile)];
  const out: string[] = [];
  const show = (value: unknown): unknown => (Array.isArray(value) ? value.map(show).join(" ") : typeof value === "number" ? Math.round(value * 100) / 100 : value);
  const near = (want: unknown, got: unknown): boolean =>
    Array.isArray(want) ? Array.isArray(got) && want.every((value, i) => near(value, got[i])) : Math.abs(Number(want) - Number(got)) <= TOLERANCE;
  const compare = (where: string, name: string, want: unknown, got: unknown) => {
    if ((name === "color" && skip.color) || (name === "weight" && skip.weight) || (name === "room" && skip.room)) return;
    const same = LENGTHS.has(name) ? near(want, got) : want === got;
    if (!same) out.push(`${where}${name}: 시안 ${show(want)} · 앱 ${show(got)}`);
  };

  if (!skip.box) {
    compare("", "width", design.width, mobile.width);
    compare("", "height", design.height, mobile.height);
  }
  for (const type of ["fills", "texts", "marks"] as const) {
    if (type !== "texts" && skip[type]) continue;
    const [want, got] = [design[type], mobile[type]];
    if (want.length !== got.length) out.push(`${type}: 시안 ${want.length}개 · 앱 ${got.length}개`);
    want.slice(0, got.length).forEach((item, i) => {
      const label = "text" in item ? ` "${item.text}"` : "";
      const other: Record<string, unknown> = got[i]!;
      // '9,250 · ' 뒤에 그림이 오는 시안의 글은 폭에 끝의 빈칸이 든다. 빈칸은 글자 크기의 1/4 이다
      const hasBlank = byPlace && "text" in item && item.text.endsWith("·") && near(item.width - item.size / 4, other.width);
      for (const [name, value] of Object.entries(item)) if (name !== "width" || !hasBlank) compare(`${type}[${i}]${label}.`, name, value, other[name]);
    });
  }
  return out;
}

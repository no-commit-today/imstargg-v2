import type { Skip } from "./boards";
import type { Measured } from "./measure";

/** 자리와 크기의 허용 오차(px). 같은 글꼴을 같은 브라우저가 그리므로 반 픽셀이면 넉넉하다. 나머지 값은 같아야 한다. */
const TOLERANCE = 0.5;
const LENGTHS = new Set(["x", "y", "width", "height", "room", "baseline", "radius"]);

/** 위에서 아래로, 같은 높이면 왼쪽에서 오른쪽으로 늘어놓는다. 반 픽셀이 안 되는 높이의 차이로 차례가 바뀌지 않게 반올림한다. */
function inPlace({ fills, texts, marks, ...size }: Measured): Measured {
  const order = <T extends { x: number }>(items: T[], topOf: (item: T) => number) =>
    items.toSorted((one, other) => Math.round(topOf(one)) - Math.round(topOf(other)) || one.x - other.x);
  return { ...size, fills: order(fills, ({ y }) => y), texts: order(texts, ({ baseline }) => baseline), marks: order(marks, ({ y }) => y) };
}

/** 다른 것을 한 줄씩 낸다. 없으면 빈 배열. `byPlace` 면 그린 차례를 보지 않고 자리대로 늘어놓고 견준다. */
export function differences(design: Measured, mobile: Measured, skip: Skip = {}, byPlace = false): string[] {
  if (byPlace) return differences(inPlace(design), inPlace(mobile), skip);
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
      for (const [name, value] of Object.entries(item)) compare(`${type}[${i}]${label}.`, name, value, other[name]);
    });
  }
  return out;
}

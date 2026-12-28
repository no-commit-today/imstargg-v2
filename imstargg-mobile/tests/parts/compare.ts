import type { Skip } from "./boards";
import type { Measured } from "./measure";

/** 자리와 크기의 허용 오차(px). 같은 글꼴을 같은 브라우저가 그리므로 반 픽셀이면 넉넉하다. 나머지 값은 같아야 한다. */
const TOLERANCE = 0.5;
const LENGTHS = new Set(["x", "y", "width", "height", "room", "baseline", "radius"]);

/** 다른 것을 한 줄씩 낸다. 없으면 빈 배열. */
export function differences(design: Measured, mobile: Measured, skip: Skip = {}): string[] {
  const out: string[] = [];
  const show = (value: unknown): unknown => (Array.isArray(value) ? value.map(show).join(" ") : typeof value === "number" ? Math.round(value * 100) / 100 : value);
  const near = (want: unknown, got: unknown): boolean =>
    Array.isArray(want) ? Array.isArray(got) && want.every((value, i) => near(value, got[i])) : Math.abs(Number(want) - Number(got)) <= TOLERANCE;
  const compare = (where: string, name: string, want: unknown, got: unknown) => {
    if ((name === "color" && skip.color) || (name === "weight" && skip.weight)) return;
    const same = LENGTHS.has(name) ? near(want, got) : want === got;
    if (!same) out.push(`${where}${name}: 시안 ${show(want)} · 앱 ${show(got)}`);
  };

  if (!skip.box) {
    compare("", "width", design.width, mobile.width);
    compare("", "height", design.height, mobile.height);
  }
  for (const kind of ["fills", "texts", "marks"] as const) {
    if (kind !== "texts" && skip[kind]) continue;
    const [want, got] = [design[kind], mobile[kind]];
    if (want.length !== got.length) out.push(`${kind}: 시안 ${want.length}개 · 앱 ${got.length}개`);
    want.slice(0, got.length).forEach((item, i) => {
      const label = "text" in item ? ` "${item.text}"` : "";
      const other: Record<string, unknown> = got[i]!;
      for (const [name, value] of Object.entries(item)) compare(`${kind}[${i}]${label}.`, name, value, other[name]);
    });
  }
  return out;
}

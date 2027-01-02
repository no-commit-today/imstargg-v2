// 디자인 시스템(저장소의 design-system/)의 값을 앱의 TypeScript 로 만든다. 값을 여기에 손으로 적지 않고 원본의 자리만 적는다.
//   pnpm ds:sync          src/ds/tokens.ts 를 쓴다
//   pnpm ds:sync --check  쓰지 않고 견주어, 다르면 종료 코드 1
// 이름은 디자인 시스템의 것 그대로다(`--ink-2` → colors["ink-2"], `.body-compact` → textStyles["body-compact"]).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const APP = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DS = path.join(APP, "../../design-system/project");
const OUT = path.join(APP, "src/ds/tokens.ts");
const tokens = JSON.parse(fs.readFileSync(path.join(DS, "tokens.json"), "utf8"));
const bundle = fs.readFileSync(path.join(DS, "components/bundle.css"), "utf8");

/** 앱에 쓰는 자리가 없는 값. 여기에 없는 것은 디자인 시스템에 새로 생기면 저절로 들어온다. */
const SKIP = new Set([
  // 키보드 포커스 고리와 로고 색: 앱에는 칠하는 자리가 없다(로고는 그림이다)
  "focus-ring", "focus-ring-inverse", "brand",
  // 컨트롤의 채움은 놓인 면이 정한다: surfaceColors 의 control-bg 로만 부른다
  "fill-on-canvas", "fill-on-float",
  // 울트라 전설의 물결은 그림 한 장이다. 색은 바탕(00)만 쓴다
  ...Array.from({ length: 11 }, (_, i) => `rarity-ultra-${String(i + 1).padStart(2, "0")}`),
  // 누르는 범위는 기기마다 다르다(안드로이드 48 · iOS 44, 결정 기록 94장)
  "touch-min",
  // 744 이상의 모양
  "title-1", "title-3", "body", "body-strong", "small", "small-strong", "metric-lg", "metric-sm",
  "avatar-36", "content-max", "gutter-desktop", "breakpoint-desktop", "breakpoint-wide", "breakpoint-side",
]);

/** 앱에 넣는 글꼴 파일의 굵기. 없는 굵기는 가까운 것으로 조용히 바뀐다. */
const WEIGHTS = [400, 500, 600, 700, 800];

/** 값의 모양이 다르면 까닭을 적고 멈춘다. */
function match(pattern, value, what) {
  const found = pattern.exec(value);
  if (!found) throw new Error(`${what} 값으로 읽지 못한다: ${value}`);
  return found;
}
const px = (value) => (value === "0" ? 0 : Number(match(/^(-?[\d.]+)px$/, value, "px")[1]));
const ms = (value) => Math.round(Number(match(/^([\d.]+)s$/, value, "초")[1]) * 1000);

// ── bundle.css 읽기 ────────────────────────────────────────

/** 맨 바깥 규칙과 744 미만의 규칙만 읽는다. 선택자 글자 그대로 → 선언 */
function parseCss(text) {
  const rules = new Map();
  const walk = (block) => {
    for (let at = 0; at < block.length; ) {
      const open = block.indexOf("{", at);
      if (open < 0) return;
      let end = open + 1;
      for (let depth = 1; depth > 0; end++) depth += block[end] === "{" ? 1 : block[end] === "}" ? -1 : 0;
      const head = block.slice(at, open).trim().replace(/\s+/g, " ");
      const body = block.slice(open + 1, end - 1);
      at = end;
      if (head === "@media (max-width: 743.98px)") walk(body);
      if (head.startsWith("@")) continue;
      const decls = rules.get(head) ?? {};
      for (const decl of body.split(/;(?=(?:[^"]*"[^"]*")*[^"]*$)/)) {
        const [, name, value] = /^\s*([\w-]+)\s*:\s*([\s\S]+?)\s*$/.exec(decl) ?? [];
        if (name) decls[name] = value;
      }
      rules.set(head, decls);
    }
  };
  walk(text.replace(/\/\*[\s\S]*?\*\//g, ""));
  return rules;
}
const RULES = parseCss(bundle);

function rule(selector) {
  const decls = RULES.get(selector);
  if (!decls) throw new Error(`bundle.css 에 '${selector}' 규칙이 없다`);
  return decls;
}
function css(selector, prop) {
  const value = rule(selector)[prop];
  if (value === undefined) throw new Error(`bundle.css 의 '${selector}' 에 ${prop} 이 없다`);
  return value;
}

/** 744 미만의 모양을 정하는 변수 */
const SHAPE = 'html, [data-shape="mobile"]';
/** 다른 규칙이 정하지 않으면 물려받는 본문 글자 */
const BODY = "html, [data-shape]";

// ── 색 ─────────────────────────────────────────────────────

const COLORS = new Map(tokens.color.tokens.map(({ name, value }) => [name, value]));

/** 색 식 → [r, g, b, a]. RN 이 읽지 못하는 별칭 · var() · color-mix() 를 여기서 푼다. */
function rgba(expr, theme, vars) {
  const value = expr.trim();
  const go = (next) => rgba(next, theme, vars);
  let m;
  if (value === "transparent") return [0, 0, 0, 0];
  if ((m = /^#([0-9a-f]{6})$/i.exec(value))) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).concat(1);
  if ((m = /^rgba\(([^)]*)\)$/.exec(value))) return m[1].split(",").map(Number);
  if ((m = /^\{([\w-]+)\}$/.exec(value) ?? /^var\(--([\w-]+)(?:, .*)?\)$/.exec(value))) {
    if (vars[m[1]]) return go(vars[m[1]]);
    const token = COLORS.get(m[1]);
    if (!token) throw new Error(`모르는 색: ${value}`);
    return go(typeof token === "string" ? token : token[theme]);
  }
  if ((m = /^color-mix\(in srgb, (.+) (\d+)%, (.+)\)$/.exec(value))) {
    const [a, b, p] = [go(m[1]), go(m[3]), Number(m[2]) / 100];
    const alpha = a[3] * p + b[3] * (1 - p);
    return [0, 1, 2].map((i) => (a[i] * a[3] * p + b[i] * b[3] * (1 - p)) / alpha).concat(alpha);
  }
  throw new Error(`색 값으로 읽지 못한다: ${value}`);
}
function hex(expr, { theme = "light", vars = {} } = {}) {
  const [r, g, b, a] = rgba(expr, theme, vars);
  return `#${[r, g, b, ...(a < 1 ? [a * 255] : [])].map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
}

/** 묶음에 넣은 색. 끝에서 빠진 색이 없는지 견준다. */
const taken = new Set();
function token(name, options) {
  taken.add(name);
  return hex(`var(--${name})`, options);
}

// ── 글자 · 그림자 ──────────────────────────────────────────

function textStyle({ fontSize, lineHeight, fontWeight, letterSpacing = "0" }) {
  const weight = Number(fontWeight);
  if (!WEIGHTS.includes(weight)) throw new Error(`글꼴 파일이 없는 굵기: ${fontWeight}`);
  const size = px(fontSize);
  const em = letterSpacing === "0" ? 0 : Number(match(/^(-?[\d.]+)em$/, letterSpacing, "em")[1]);
  return {
    fontSize: size,
    lineHeight: lineHeight === "1" ? size : px(lineHeight),
    fontWeight: weight,
    letterSpacing: Math.round(size * em * 100) / 100,
  };
}

/** 글자를 읽은 선택자. 끝에서 앱만 달리 정한 글자가 없는지 견준다. */
const textSelectors = new Set();

/** 글자 토큰에 없고 부품의 CSS 에만 있는 글자. 한 요소에 걸리는 규칙을 차례로 겹친다(뒤가 이긴다). 굵기를 정하지 않으면 CSS 의 처음 값 400 이다. */
function textFrom(...selectors) {
  selectors.forEach((selector) => textSelectors.add(selector));
  const decls = Object.assign({ "font-weight": "400" }, ...selectors.map(rule));
  const read = (prop) => {
    if (!decls[prop]) throw new Error(`bundle.css 의 '${selectors.join("' · '")}' 에 ${prop} 이 없다`);
    return decls[prop].replace(/var\((--[\w-]+)\)/g, (_, name) => decls[name] ?? css(SHAPE, name));
  };
  return textStyle({
    fontSize: read("font-size"),
    lineHeight: read("line-height"),
    fontWeight: read("font-weight"),
    letterSpacing: decls["letter-spacing"],
  });
}

/** 두 부품이 한 이름으로 쓰는 글자. 한쪽만 바뀌면 이름을 나눠야 하므로 멈춘다. */
function sharedText(...places) {
  const styles = places.map((selectors) => textFrom(...selectors));
  if (new Set(styles.map((style) => JSON.stringify(style))).size > 1) {
    const found = places.map((selectors, i) => `'${selectors.join("' · '")}' ${JSON.stringify(styles[i])}`);
    throw new Error(`한 이름으로 쓰는 글자가 서로 다르다: ${found.join(", ")}`);
  }
  return styles[0];
}

function boxShadow(value) {
  return value.split(/,(?![^(]*\))/).map((one) => {
    const [, x, y, blur, color] = match(/^(\S+) (\S+) (\S+) (rgba\(.*\))$/, one.trim(), "그림자");
    return { offsetX: px(x), offsetY: px(y), blurRadius: px(blur), color: hex(color) };
  });
}

// ── 묶음: 이름 → 값, 또는 [값, 쓰는 자리] ───────────────────

const used = (list) => list.filter(({ name }) => !SKIP.has(name));
const plainColors = used(tokens.color.tokens).filter(({ name }) => !/^(on-)?(tier|rarity|mode)-/.test(name));
const keysOf = (prefix) => tokens.color.tokens.filter(({ name }) => name.startsWith(prefix)).map(({ name }) => name.slice(prefix.length));
const fromKeys = (keys, make) => Object.fromEntries(keys.map((key) => [key, make(key)]));
/** `space-12` → 12, `radius-pill` → pill */
const scale = (family) => Object.fromEntries(used(tokens[family].tokens).map(({ name, value, usage }) => [name.split("-").at(-1), [px(value), usage]]));
/** 어두운 테마에서 값이 달라지는 색. 웹의 `data-theme="dark"` 안과 같다. */
const dark = Object.fromEntries(plainColors.map(({ name }) => [name, token(name, { theme: "dark" })]).filter(([name, value]) => value !== token(name)));

const GAME_TEXT = ".isg-hero__name, .isg-mode--band > span:first-of-type";

const groups = {
  colors: [
    "이름으로 부르는 색.",
    {
      ...Object.fromEntries(plainColors.map(({ name, usage }) => [name, [token(name), usage]])),
      "victory-row": [hex(css('.isg-result-row[data-result="victory"]', "background")), "승리 전투 행의 면."],
      "defeat-row": [hex(css('.isg-result-row[data-result="defeat"]', "background")), "패배 전투 행의 면."],
      "defeat-arc": [hex(css(".isg-donut__defeat", "stroke")), "최근 전투 요약 도넛의 패 호."],
      "map-chip": [hex(css(".isg-event__left", "background")), "맵 그림 위 남은 시간 칩의 반투명 바탕."],
    },
  ],
  surfaceColors: [
    "놓인 면에 따라 달라지는 색. 적지 않은 색은 colors 와 같다. canvas 쪽 바탕 · card 카드와 표 · float 떠 있는 창 · profile 플레이어와 클럽의 어두운 머리 · header 헤더와 홈의 머리.",
    {
      canvas: { "control-bg": hex(css("html, [data-theme]", "--control-bg")) },
      card: { "control-bg": hex(css(".isg-card, .isg-table-wrap, .isg-surface", "--control-bg")) },
      float: fromKeys(["control-bg", "fill", "surface-hover"], (name) => hex(css(".isg-float", `--${name}`))),
      profile: { "control-bg": hex(css("html, [data-theme]", "--control-bg"), { theme: "dark" }), ...dark },
      header: {
        "control-bg": hex(css(".isg-search--onheader", "background")),
        "surface-hover": hex(css(".isg-header .isg-btn--icon:active", "background")),
        ink: hex(css(".isg-header", "color")),
        "ink-2": hex(css(".isg-header .isg-btn--icon", "color")),
      },
    },
  ],
  tierColors: [
    "티어 배지. D 만 채움 없이 점선 테두리다.",
    {
      ...fromKeys(["S", "A", "B", "C"], (tier) => ({ bg: token(`tier-${tier.toLowerCase()}-bg`), ink: token(`tier-${tier.toLowerCase()}-ink`) })),
      D: { line: token("tier-d-line"), ink: token("tier-d-ink") },
    },
  ],
  rarityColors: [
    "희귀도. 울트라 전설은 이 바탕 위에 물결 그림을 깐다.",
    fromKeys(keysOf("on-rarity-"), (key) => ({ bg: token(key === "ultra" ? "rarity-ultra-00" : `rarity-${key}`), ink: token(`on-rarity-${key}`) })),
  ],
  modeColors: [
    "게임 모드. 색을 정하지 않은 모드는 other. card 는 이벤트 카드의 면이고 pressed 는 눌렀을 때다.",
    {
      ...fromKeys(keysOf("on-mode-").filter((key) => key !== "other"), (key) => {
        const vars = { "mode-bg": `var(--mode-${key})` };
        return {
          bg: token(`mode-${key}`),
          ink: token(`on-mode-${key}`),
          card: hex(css(".isg-event", "background"), { vars }),
          pressed: hex(css(".isg-event:active", "background"), { vars }),
        };
      }),
      other: {
        bg: token("mode-other"),
        ink: token("on-mode-other"),
        card: hex(css(".isg-event.isg-mode:not([data-mode])", "--mode-bg")),
        pressed: hex(css(".isg-event.isg-mode:not([data-mode]):active", "background")),
      },
    },
  ],
  textStyles: [
    "글자 묶음. 크기 · 줄 높이 · 굵기 · 자간을 따로 적지 않는다.",
    {
      ...Object.fromEntries(tokens.type.groups.flatMap(({ styles }) => used(styles).map((style) => [style.name, [textStyle(style), style.usage]]))),
      tab: [sharedText([".isg-tabs__tab"], [".isg-header__nav-link", ".isg-header__mobile .isg-header__nav-link"]), "꺼진 탭과 헤더의 꺼진 메뉴."],
      "tab-strong": [
        sharedText(
          [".isg-tabs__tab", '.isg-tabs__tab:is([aria-current="page"], [aria-current="location"])'],
          [
            ".isg-header__nav-link",
            '.isg-header__nav-link:is([aria-current="page"], [aria-current="true"])',
            ".isg-header__mobile .isg-header__nav-link",
            '.isg-header__mobile .isg-header__nav-link:is([aria-current="page"], [aria-current="true"])',
          ],
        ),
        "켜진 탭과 켜진 메뉴.",
      ],
      field: [textFrom(BODY, ".isg-search__input"), "검색 칸에 적는 글."],
      mark: [
        sharedText([".isg-donut__pct"], [BODY, ".isg-table__title", ":is(.isg-searchdrop__title, .isg-table__title) > mark"]),
        "검색 결과의 이름에서 맞은 글자, 도넛의 승률.",
      ],
      "data-mark": [textFrom(".isg-table__sub", ":is(.isg-searchdrop__sub, .isg-table__sub) mark"), "검색 결과의 태그에서 맞은 글자."],
      "caption-mark": [textFrom(".isg-searchdrop__sub", ":is(.isg-searchdrop__sub, .isg-table__sub) mark"), "검색 미리보기의 작은 글에서 맞은 태그."],
      prose: [textFrom(BODY, ".isg-prose"), "소개처럼 읽는 글."],
      "rank-delta": [textFrom(".isg-delta", ".isg-rank > .isg-delta"), "순위 아래의 오름 · 내림."],
      "home-win-rate": [textFrom(".isg-best__stat"), "홈 '이번 패치 티어 상위' 의 승률."],
      "win-rate-diff": [textFrom(".isg-maphero__pick", ".isg-maphero__pick > strong"), "이벤트 상세 머리의 '전체 대비'."],
      tier: [textFrom(".isg-tier"), "티어 배지 24."],
      "badge-small": [sharedText([".isg-avatar", ".isg-avatar--24"], [".isg-tier", ".isg-tier--sm"]), "티어 배지 20, 얼굴 24 의 첫 글자."],
      "badge-large": [textFrom(".isg-avatar", ".isg-avatar--64"), "얼굴 64 의 첫 글자."],
      "game-name": [textFrom(".isg-hero__name", GAME_TEXT), "게임 결 글자: 브롤러 머리의 이름."],
      "game-mode": [textFrom(".isg-mode--band", GAME_TEXT), "게임 결 글자: 모드 띠의 모드 이름."],
    },
  ],
  space: ["간격.", scale("spacing")],
  radius: ["모서리.", scale("radius")],
  sizes: [
    "컨트롤과 행의 크기.",
    {
      ...Object.fromEntries(used(tokens.size.tokens).map(({ name, value, usage }) => [name, [px(value), usage]])),
      "topbar-h": [px(css("html", "--topbar-h")), "헤더(메뉴 줄)의 높이. 상태 줄은 뺀 값이다."],
      "card-head-h": [px(css(SHAPE, "--card-head-h")), "카드 머리의 높이."],
    },
  ],
  shadows: [
    "떠 있는 것에만 쓴다.",
    Object.fromEntries(used(tokens.shadow.tokens).map(({ name, value, usage }) => [name.replace("shadow-", ""), [boxShadow(value.light), usage]])),
  ],
  motion: [
    "움직임의 시간(ms)과 곡선(cubic-bezier 의 네 수).",
    {
      press: [ms(css("html", "--dur-press")), "눌러 줄어드는 시간."],
      "press-scale": [Number(css("html", "--press-scale")), "채운 컨트롤이 눌린 동안의 크기."],
      state: [ms(css("html", "--dur-state")), "색이 바뀌는 시간, 꺾쇠의 회전."],
      reveal: [ms(css("html", "--dur-reveal")), "펼친 내용이 나타나는 시간."],
      bar: [ms(css("html", "--dur-bar")), "헤더가 숨고 나오는 시간."],
      "delay-busy": [ms(css("html", "--delay-busy")), "기다림 표시를 늦추는 시간."],
      ease: [match(/^cubic-bezier\((.*)\)$/, css("html", "--ease-move"), "곡선")[1].split(",").map(Number), "자리가 움직이는 곡선."],
    },
  ],
};

// ── 빠진 이름 ──────────────────────────────────────────────

const names = [tokens.color, tokens.spacing, tokens.radius, tokens.size, tokens.shadow, ...tokens.type.groups].flatMap((family) =>
  (family.tokens ?? family.styles).map(({ name }) => name),
);
const gone = [...SKIP].filter((name) => !names.includes(name));
if (gone.length) throw new Error(`SKIP 의 이름이 디자인 시스템에 없다: ${gone.join(", ")}`);
// 티어 · 희귀도 · 모드는 짝(bg · ink)으로 넣으므로 한쪽만 생기면 저절로 들어오지 않는다
const missed = [...COLORS.keys()].filter((name) => !SKIP.has(name) && !taken.has(name));
if (missed.length) throw new Error(`어느 묶음에도 없는 색이다. 묶음이나 SKIP 에 넣는다: ${missed.join(", ")}`);

// ── 앱만 다른 글자 ─────────────────────────────────────────

// 디자인 시스템은 앱에서만 다른 모양을 `[data-platform]` 규칙에 둔다. 위에서 읽은 글자를 거기서 바꾸면 앱이 옛것으로 남는다
const classesOf = (selector) => selector.match(/\.[\w-]+/g) ?? [];
const textClasses = new Set([...textSelectors].flatMap(classesOf));
/** 규칙이 걸리는 요소의 클래스. 끝이 태그면 바로 앞의 것이다: `.a .b > mark` → .b */
const targetClasses = (selector) => classesOf(selector.split(/[ >+~]+(?![^(]*\))/).findLast((part) => part.includes(".")) ?? "");
for (const [head, decls] of RULES) {
  const props = ["font-size", "line-height", "font-weight", "letter-spacing"].filter((prop) => decls[prop]);
  const platform = head.split(/, ?(?![^(]*\))/).filter((selector) => selector.startsWith("[data-platform"));
  if (!props.length || textSelectors.has(head) || !platform.flatMap(targetClasses).some((name) => textClasses.has(name))) continue;
  throw new Error(`bundle.css 의 '${head}' 이 앱의 글자를 따로 정한다: ${props.join(", ")}. 이 규칙을 읽지 않으므로 그 클래스를 읽는 textFrom 에 함께 적는다`);
}

// ── 쓰기 ───────────────────────────────────────────────────

const key = (name) => (/^(\d+|[A-Za-z]\w*)$/.test(name) ? name : JSON.stringify(name));
const literal = (value) => {
  if (Array.isArray(value)) return `[${value.map(literal).join(", ")}]`;
  if (typeof value !== "object") return JSON.stringify(value);
  return `{ ${Object.entries(value).map(([name, inner]) => `${key(name)}: ${literal(inner)}`).join(", ")} }`;
};
const blocks = Object.entries(groups).map(([name, [note, entries]]) => {
  const rows = Object.entries(entries).map(([entry, value]) =>
    Array.isArray(value) ? `  /** ${value[1]} */\n  ${key(entry)}: ${literal(value[0])},` : `  ${key(entry)}: ${literal(value)},`,
  );
  return `/** ${note} */\nexport const ${name} = {\n${rows.join("\n")}\n} as const;\n`;
});
const output = `// 만든 파일이다. 고치지 않는다(pnpm ds:sync). 원본: design-system/project 의 tokens.json · components/bundle.css\n\n${blocks.join("\n")}`;

if (process.argv.includes("--check")) {
  if (!fs.existsSync(OUT) || fs.readFileSync(OUT, "utf8") !== output) {
    console.error("src/ds/tokens.ts 가 디자인 시스템과 다르다. pnpm ds:sync 로 다시 만든다");
    process.exit(1);
  }
  console.log("ds-sync ok");
} else {
  fs.writeFileSync(OUT, output);
  console.log(`ds-sync wrote ${path.relative(APP, OUT)}`);
}

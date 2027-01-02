import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { builtinModules } from "node:module";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

/**
 * 층·도메인 경계 검사 (설계 `docs/superpowers/specs/2026-12-08-frontend-redesign-implementation-design.md` 4절). TypeScript Compiler API 로 import · `export … from` ·
 * 동적 `import()` 를 실제 파일로 풀어(상대 경로 우회도 잡는다) 규칙을 검사한다.
 *
 * 웹의 `src` · `app` 과 웹 · 모바일 앱이 함께 읽는 `../shared/src` 전체를 본다. 보고에서 공유 코드는 `shared/src/…` 로 적는다.
 * `src` 아래 층이 아닌 폴더의 파일은 그 자체로 위반이다.
 * `*.test.ts(x)` 는 검사 대상 밖이다(테스트는 QueryClient 래퍼 등으로 규칙 밖을 쓸 수 있다).
 */
const WEB_ROOTS = ["src", "app"];
const SHARED_ROOTS = ["src"];

/** 같은 HTML 을 모두에게 내보내는 주소: CDN 에 두는 홈 · 목록 · 랭킹, ISR 상세 둘. */
const SHARED_HTML_ROUTES = [
  "app/page.tsx",
  "app/brawlers/page.tsx",
  "app/brawlers/[id]/page.tsx",
  "app/events/page.tsx",
  "app/events/[id]/page.tsx",
  "app/rankings/page.tsx",
  "app/rankings/clubs/page.tsx",
  "app/rankings/brawlers/page.tsx",
];

const SEARCH_PARAMS_HOME = "src/features/search/HeaderSearchField.tsx";
const WEB_THEME_EXCEPTION = { file: "src/web/providers/ThemeProvider.tsx", pkg: "next-themes" };
/** 공유 코드가 `@/lib/…` 로 부르지만 앱마다 자기 것을 두는 파일. */
const PER_APP_FILES = ["src/lib/env.ts", "src/lib/http/rethrow.ts"];
const LIB_NEXT_EXCEPTION = { file: "src/lib/http/rethrow.ts", spec: "next/navigation" };

/** 허용된 도메인 사이 방향. `enums` · `queryKeys` 는 누구나(의존으로 세지 않는다). */
const DOMAIN_EDGES: Record<string, string[]> = {
  player: ["brawler"],
  battle: ["brawler", "event"],
  statistics: ["brawler"],
};
const DOMAIN_COMMON = ["enums", "queryKeys"];

type Import = {
  spec: string;
  typeOnly: boolean;
  /** 해석한 저장소 기준 상대 경로. 외부 패키지면 null. */
  target: string | null;
  external: boolean;
  /** 안쪽 import 인데 파일을 못 찾았다. */
  unresolved: boolean;
};
type FileInfo = {
  rel: string;
  imports: Import[];
  useClient: boolean;
  idents: Set<string>;
};
type Place =
  | { layer: "lib" | "web" | "ds" | "shell" | "unknown" | "outside" }
  | { layer: "domains"; domain: string }
  | { layer: "features"; feature: string }
  | { layer: "app"; route: string };

export type Report = {
  layer: string[];
  domain: string[];
  cycles: string[];
  useClient: string[];
  searchParams: string[];
  sharedHtml: string[];
  domainFiles: string[];
  libNext: string[];
  shared: string[];
};

const posix = (p: string) => p.split(path.sep).join("/");
const isTest = (rel: string) => /\.test\.tsx?$/.test(rel);
const isShared = (rel: string) => rel.startsWith("shared/");
const DOMAIN_API = /^shared\/src\/domains\/[^/]+\/api(\.tsx?|\/)/;

type Roots = { web: string; shared: string };
/** 웹의 파일은 웹 기준, 공유 코드는 `shared/` 를 붙인 경로. */
function relOf(roots: Roots, abs: string): string {
  const inShared = path.relative(roots.shared, abs);
  return inShared.startsWith("..") ? posix(path.relative(roots.web, abs)) : `shared/${posix(inShared)}`;
}

function listFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    if (name === "node_modules") continue;
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) out.push(...listFiles(full));
    else if (/\.tsx?$/.test(name) && !name.endsWith(".d.ts")) out.push(full);
  }
  return out;
}

function placeOf(rel: string): Place {
  const seg = (isShared(rel) ? rel.slice("shared/".length) : rel).split("/");
  if (seg[0] === "app") {
    // `app/_components` · `app/_lib` 는 홈(최상위 경로)의 것이다.
    return { layer: "app", route: seg.length > 2 && !seg[1].startsWith("_") ? seg[1] : "" };
  }
  if (seg[0] !== "src") return { layer: "outside" };
  switch (seg[1]) {
    case "lib":
    case "web":
    case "ds":
    case "shell":
      return { layer: seg[1] };
    case "domains":
      return {
        layer: "domains",
        domain: seg.length > 3 ? seg[2] : seg[2].replace(/\.tsx?$/, ""),
      };
    case "features":
      return { layer: "features", feature: seg[2] };
    default:
      return { layer: "unknown" };
  }
}

function pkgOf(spec: string): string {
  const s = spec.split("/");
  return spec.startsWith("@") ? s.slice(0, 2).join("/") : s[0];
}
const isBuiltin = (spec: string) =>
  spec.startsWith("node:") || builtinModules.includes(pkgOf(spec));

const nextish = (spec: string) => spec === "next" || spec.startsWith("next/");

/** 층별로 import 해도 되는 외부 패키지. */
function externalAllowed(place: Place, spec: string, rel?: string): boolean {
  const pkg = pkgOf(spec);
  // 테마 공급자 한 파일만 next-themes 를 감싼다(web 층의 UI 패키지 금지에서 뺀다).
  if (rel === WEB_THEME_EXCEPTION.file && pkg === WEB_THEME_EXCEPTION.pkg) return true;
  switch (place.layer) {
    case "lib":
      // next 는 전용 규칙(libNext)이 예외 하나만 남긴다.
      return ["clsx"].includes(pkg) || nextish(spec);
    case "web":
      return (
        ["react", "react-dom", "@tanstack/react-query", "@tanstack/react-query-devtools", "@next/third-parties"].includes(pkg) ||
        nextish(spec) ||
        isBuiltin(spec) // og 글꼴을 서버에서 읽는다(node:fs · node:path)
      );
    case "ds":
      return (
        ["react", "radix-ui", "lucide-react", "clsx"].includes(pkg) || spec === "next/link"
      );
    case "domains":
      // react · react-query 는 전용 규칙(domainFiles)이 queries.ts 만 남긴다.
      return ["react", "@tanstack/react-query"].includes(pkg);
    case "features":
      return (
        ["react", "react-dom", "@tanstack/react-query", "clsx", "lucide-react"].includes(pkg) ||
        nextish(spec)
      );
    case "shell":
      return ["react", "react-dom", "clsx", "lucide-react"].includes(pkg) || nextish(spec);
    case "app":
      return true;
    default:
      return false;
  }
}

function layerRule(from: Place, to: Place, fromRel: string, toRel: string, typeOnly: boolean): string | null {
  switch (from.layer) {
    case "lib":
      return to.layer === "lib" ? null : "lib 은 lib 만 import 한다";
    case "web":
      return to.layer === "lib" || to.layer === "web" ? null : "web 은 lib · web 만 import 한다";
    case "ds":
      return to.layer === "lib" || to.layer === "ds" ? null : "ds 는 lib · ds 만 import 한다";
    case "domains":
      if (to.layer === "lib") return null;
      if (to.layer === "domains") return null; // 방향은 domainViolations 가 본다
      return "domains 는 lib · domains 만 import 한다";
    case "features":
      if (["lib", "web", "ds", "domains"].includes(to.layer)) return null;
      if (to.layer === "features")
        return to.feature === from.feature ? null : "features 는 다른 기능을 import 하지 않는다";
      return "features 는 lib · web · ds · domains · 같은 기능만 import 한다";
    case "shell":
      if (["lib", "web", "ds", "features", "shell"].includes(to.layer)) return null;
      if (to.layer === "domains") {
        if (DOMAIN_API.test(toRel)) return "shell 은 domains/*/api 를 import 하지 않는다";
        return typeOnly ? null : "shell 은 domains 의 타입(import type)만 import 한다";
      }
      return "shell 은 lib · web · ds · features · domains(타입)만 import 한다";
    case "app":
      if (to.layer === "app") {
        const own = /(^|\/)(_components|_lib)(\/|$)/.test(toRel);
        if (own && to.route !== from.route) return "app 은 다른 최상위 경로의 _components · _lib 를 import 하지 않는다";
        return null;
      }
      return to.layer === "outside" ? "app 이 src · app · shared/src 밖을 import 한다" : null;
    default:
      return null;
  }
}

/** 별칭이면 tsconfig 의 `@/*` 처럼 웹의 src 에서 먼저 찾고 없으면 shared 의 src 에서 찾는다. */
function resolveLocal(candidates: string[], from: string, host: ts.ModuleResolutionHost): string | undefined {
  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
    const found = ts.resolveModuleName(
      candidate,
      from,
      { moduleResolution: ts.ModuleResolutionKind.Bundler, allowJs: true, resolveJsonModule: true },
      host,
    ).resolvedModule?.resolvedFileName;
    if (found) return found;
  }
  return undefined;
}

function analyzeFile(roots: Roots, abs: string, host: ts.ModuleResolutionHost): FileInfo {
  const rel = relOf(roots, abs);
  const text = readFileSync(abs, "utf8");
  const sf = ts.createSourceFile(
    abs,
    text,
    ts.ScriptTarget.Latest,
    true,
    abs.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const imports: Import[] = [];
  const idents = new Set<string>();

  const add = (spec: string, typeOnly: boolean) => {
    const candidates = spec.startsWith(".")
      ? [path.resolve(path.dirname(abs), spec)]
      : spec.startsWith("@/")
        ? [roots.web, roots.shared].map((root) => path.join(root, "src", spec.slice(2)))
        : null;
    if (candidates === null) {
      imports.push({ spec, typeOnly, target: null, external: true, unresolved: false });
      return;
    }
    const resolved = resolveLocal(candidates, abs, host);
    imports.push({
      spec,
      typeOnly,
      target: resolved ? relOf(roots, resolved) : null,
      external: false,
      unresolved: !resolved,
    });
  };

  const visit = (node: ts.Node) => {
    if (ts.isIdentifier(node)) idents.add(node.text);
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const c = node.importClause;
      const typeOnly =
        !!c &&
        (c.isTypeOnly ||
          (!c.name &&
            !!c.namedBindings &&
            ts.isNamedImports(c.namedBindings) &&
            c.namedBindings.elements.length > 0 &&
            c.namedBindings.elements.every((e) => e.isTypeOnly)));
      add(node.moduleSpecifier.text, typeOnly);
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      add(node.moduleSpecifier.text, node.isTypeOnly);
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      add(node.arguments[0].text, false);
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument) &&
      ts.isStringLiteral(node.argument.literal)
    ) {
      add(node.argument.literal.text, true);
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);

  let useClient = false;
  for (const st of sf.statements) {
    if (ts.isExpressionStatement(st) && ts.isStringLiteral(st.expression)) {
      if (st.expression.text === "use client") useClient = true;
    } else break;
  }
  return { rel, imports, useClient, idents };
}

function findCycles(files: Map<string, FileInfo>): string[] {
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const onStack = new Set<string>();
  const stack: string[] = [];
  const out: string[] = [];
  let i = 0;
  const strong = (v: string) => {
    index.set(v, i);
    low.set(v, i);
    i += 1;
    stack.push(v);
    onStack.add(v);
    for (const imp of files.get(v)!.imports) {
      const w = imp.target;
      if (!w || !files.has(w)) continue;
      if (!index.has(w)) {
        strong(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (onStack.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!));
    }
    if (low.get(v) === index.get(v)) {
      const comp: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        onStack.delete(w);
        comp.push(w);
      } while (w !== v);
      const selfLoop = comp.length === 1 && files.get(v)!.imports.some((x) => x.target === v);
      if (comp.length > 1 || selfLoop) {
        const sorted = comp.sort();
        out.push(`${[...sorted, sorted[0]].join(" → ")}: 순환 import`);
      }
    }
  };
  for (const v of [...files.keys()].sort()) if (!index.has(v)) strong(v);
  return out;
}

/**
 * 웹과 모바일 앱이 함께 읽는 코드의 자리. shared 는 shared 안의 파일과 앱마다 자기 것을 두는 둘(PER_APP_FILES)만 부른다.
 * 기능 파일은 외부 패키지도 쓰지 않는다(lib · domains 의 패키지는 층 규칙이 본다). 타입만이어도 같다.
 */
function sharedViolations(files: Map<string, FileInfo>): string[] {
  const out: string[] = [];
  for (const f of files.values()) {
    const { layer } = placeOf(f.rel);
    if (!isShared(f.rel)) {
      if (layer === "domains" || (layer === "lib" && !PER_APP_FILES.includes(f.rel)))
        out.push(`${f.rel} → (파일): ${layer} 는 shared/src/${layer} 에 둔다`);
      if (files.has(`shared/${f.rel}`)) out.push(`${f.rel} → (파일): 같은 경로가 shared 에도 있어 그것을 가린다`);
      continue;
    }
    if (layer !== "lib" && layer !== "domains" && layer !== "features")
      out.push(`${f.rel} → (파일): shared/src 에는 lib · domains · features 만 둔다`);
    // JSX 는 react 를 import 하지 않아도 react 를 쓰므로 확장자로 막는다.
    if (f.rel.endsWith(".tsx")) out.push(`${f.rel} → (파일): shared/src 에 .tsx 를 두지 않는다`);
    for (const imp of f.imports) {
      if (imp.external) {
        if (layer === "features") out.push(`${f.rel} → ${imp.spec}: shared 의 기능 파일은 외부 패키지를 쓰지 않는다`);
      } else if (imp.target && !isShared(imp.target) && !PER_APP_FILES.includes(imp.target)) {
        out.push(`${f.rel} → ${imp.target}: shared 는 shared 안의 파일과 ${PER_APP_FILES.join(" · ")} 만 import 한다`);
      }
    }
  }
  return out.sort();
}

export function analyze(roots: Roots): Report {
  const host = ts.sys;
  const files = new Map<string, FileInfo>();
  const entries = [...WEB_ROOTS.map((r) => path.join(roots.web, r)), ...SHARED_ROOTS.map((r) => path.join(roots.shared, r))];
  for (const abs of entries.flatMap(listFiles)) {
    const rel = relOf(roots, abs);
    if (!isTest(rel)) files.set(rel, analyzeFile(roots, abs, host));
  }

  const rep: Report = { layer: [], domain: [], cycles: [], useClient: [], searchParams: [], sharedHtml: [], domainFiles: [], libNext: [], shared: [] };
  for (const f of [...files.values()].sort((a, b) => a.rel.localeCompare(b.rel))) {
    const from = placeOf(f.rel);
    for (const imp of f.imports) {
      if (imp.external) {
        if (!externalAllowed(from, imp.spec, f.rel))
          rep.layer.push(`${f.rel} → ${imp.spec}: ${from.layer} 층에서 쓸 수 없는 외부 패키지`);
        if (from.layer === "lib" && nextish(imp.spec) && !(f.rel === LIB_NEXT_EXCEPTION.file && imp.spec === LIB_NEXT_EXCEPTION.spec))
          rep.libNext.push(`${f.rel} → ${imp.spec}: lib 의 next import 는 ${LIB_NEXT_EXCEPTION.file} 의 ${LIB_NEXT_EXCEPTION.spec} 만`);
        if (from.layer === "domains" && ["react", "@tanstack/react-query"].includes(pkgOf(imp.spec)) && !/^shared\/src\/domains\/[^/]+\/queries\.ts$/.test(f.rel))
          rep.domainFiles.push(`${f.rel} → ${imp.spec}: react · react-query 는 queries.ts 만`);
        continue;
      }
      if (imp.unresolved || !imp.target) {
        rep.layer.push(`${f.rel} → ${imp.spec}: 파일을 찾지 못했다`);
        continue;
      }
      const to = placeOf(imp.target);
      const why = layerRule(from, to, f.rel, imp.target, imp.typeOnly);
      if (why) rep.layer.push(`${f.rel} → ${imp.target}: ${why}`);

      if (from.layer === "domains" && to.layer === "domains" && from.domain !== to.domain) {
        const ok = DOMAIN_COMMON.includes(to.domain)
          ? from.domain !== "enums" && from.domain !== "queryKeys"
          : (DOMAIN_EDGES[from.domain] ?? []).includes(to.domain);
        if (!ok) rep.domain.push(`${f.rel} → ${imp.target}: 허용되지 않은 도메인 방향(${from.domain} → ${to.domain})`);
      }
      if (f.useClient && !imp.typeOnly && DOMAIN_API.test(imp.target))
        rep.useClient.push(`${f.rel} → ${imp.target}: "use client" 파일은 domains/*/api 의 값을 import 하지 않는다`);
    }
    if (f.idents.has("useSearchParams") && f.rel !== SEARCH_PARAMS_HOME)
      rep.searchParams.push(`${f.rel} → useSearchParams: ${SEARCH_PARAMS_HOME} 만 쓸 수 있다`);
    if (SHARED_HTML_ROUTES.includes(f.rel) && f.idents.has("searchParams"))
      rep.sharedHtml.push(`${f.rel} → searchParams: 같은 HTML 을 내보내는 주소는 searchParams 를 읽지 않는다`);
    if (from.layer === "unknown")
      rep.layer.push(`${f.rel} → (파일): src 아래 층(lib · web · ds · domains · features · shell)이 아닌 자리`);
  }
  rep.cycles = findCycles(files);
  rep.shared = sharedViolations(files);
  return rep;
}

const WEB = path.resolve(__dirname, "..");
const ROOTS: Roots = { web: WEB, shared: path.resolve(WEB, "../shared") };
const FIXTURE = path.resolve(__dirname, "architecture.fixtures");
const real = analyze(ROOTS);

describe("검사기 자체 (tests/architecture.fixtures)", () => {
  const r = analyze({ web: FIXTURE, shared: path.join(FIXTURE, "shared") });
  const has = (list: string[], needle: string) => list.some((v) => v.includes(needle));
  const all = [...r.layer, ...r.domain, ...r.useClient, ...r.libNext, ...r.domainFiles, ...r.searchParams, ...r.sharedHtml, ...r.cycles, ...r.shared];
  const about = (file: string) => all.filter((v) => v.startsWith(file));

  it("예시에서 위반을 찾는다", () => {
    expect(r.layer).toContain("shared/src/lib/leak.ts → app/page.tsx: lib 은 lib 만 import 한다");
    expect(has(r.layer, "shared/src/lib/impure.ts → react")).toBe(true);
    expect(has(r.domain, "shared/src/domains/brawler/reverse.ts → shared/src/domains/player/api.ts")).toBe(true);
    expect(has(r.cycles, "shared/src/lib/cycleA.ts → shared/src/lib/cycleB.ts → shared/src/lib/cycleA.ts")).toBe(true);
    expect(has(r.useClient, "src/features/x/Client.tsx → shared/src/domains/player/api.ts")).toBe(true);
    expect(has(r.searchParams, "src/shell/Bad.tsx")).toBe(true);
    expect(has(r.sharedHtml, "app/brawlers/page.tsx")).toBe(true);
    expect(has(r.domainFiles, "shared/src/domains/brawler/hook.ts → @tanstack/react-query")).toBe(true);
  });

  it("src 아래 층이 아닌 폴더의 파일은 그 자체로 위반이다", () => {
    expect(has(r.layer, "src/components/Old.ts")).toBe(true);
  });

  it("export … from · 동적 import() · 부수 효과 import 도 위반으로 잡는다", () => {
    expect(has(r.layer, "shared/src/lib/reexport.ts → app/page.tsx")).toBe(true);
    expect(has(r.layer, "shared/src/lib/dynamic.ts → app/page.tsx")).toBe(true);
    expect(has(r.layer, "shared/src/lib/sideeffect.ts → app/page.tsx")).toBe(true);
  });

  it("lib 의 next 는 rethrow.ts 의 next/navigation 만 허용한다", () => {
    expect(r.libNext.map((v) => v.split(":")[0])).toEqual(["shared/src/lib/nextBad.ts → next/link"]);
    expect(about("src/lib/http/rethrow.ts")).toEqual([]);
  });

  it("shell: domains 값 · api 는 막고 타입만은 허용한다", () => {
    expect(has(r.layer, "src/shell/ValueDomain.tsx → shared/src/domains/brawler/model.ts")).toBe(true);
    expect(has(r.layer, "src/shell/ApiType.tsx → shared/src/domains/player/api.ts")).toBe(true);
    expect(about("src/shell/TypeOk.tsx")).toEqual([]);
  });

  it("features: 다른 기능은 막고, lucide-react 는 허용 · radix-ui 는 막는다", () => {
    expect(has(r.layer, "src/features/y/Cross.tsx → src/features/x/Client.tsx")).toBe(true);
    expect(about("src/features/y/Icons.tsx")).toEqual([]);
    expect(has(r.layer, "src/features/y/Radix.tsx → radix-ui")).toBe(true);
  });

  it("shared: 웹의 파일 · 기능 파일의 외부 패키지는 타입만이어도 막고, .tsx 와 층이 아닌 폴더도 짚는다", () => {
    const leaks = ["leak", "dynamic", "reexport", "sideeffect"].map((name) => `shared/src/lib/${name}.ts → app/page.tsx`);
    expect(r.shared.filter((v) => v.startsWith("shared/")).map((v) => v.split(":")[0])).toEqual([
      "shared/src/domains/brawler/Comp.tsx → (파일)",
      "shared/src/ds/Part.ts → (파일)",
      "shared/src/features/x/Jsx.tsx → (파일)",
      "shared/src/features/x/bad.ts → react",
      "shared/src/features/x/bad.ts → src/features/x/webOnly.ts",
      "shared/src/features/x/bad.ts → src/web/store.ts",
      "shared/src/lib/Jsx.tsx → (파일)",
      ...leaks.sort(),
    ]);
  });

  it("웹의 도메인 · 앱마다 두는 둘이 아닌 lib · shared 를 가리는 같은 경로를 짚는다", () => {
    expect(r.shared.filter((v) => v.startsWith("src/")).map((v) => v.split(":")[0])).toEqual([
      "src/domains/brawler/webDomain.ts → (파일)",
      "src/features/y/rule.ts → (파일)",
      "src/lib/webLib.ts → (파일)",
    ]);
  });

  it("app: 다른 최상위 경로의 _components 는 막고 같은 경로(하위 포함)는 허용한다", () => {
    expect(has(r.layer, "app/brawlers/Cross.tsx → app/rankings/_components/R.tsx")).toBe(true);
    expect(about("app/brawlers/[id]/Own.tsx")).toEqual([]);
  });

  it("깨끗한 예시(import type · 같은 층 값 re-export · 허용된 도메인 방향)는 위반이 없다", () => {
    for (const f of [
      "src/features/clean/UseClientTypeOnly.tsx",
      "src/features/clean/TypeReexport.ts",
      "shared/src/lib/okReexport.ts",
      "shared/src/lib/okValue.ts",
      "shared/src/domains/player/usesBrawler.ts",
      "shared/src/domains/player/api.ts",
      "shared/src/features/x/good.ts",
    ])
      expect(about(f)).toEqual([]);
  });
});

describe("경계 규칙 (웹과 shared 전체)", () => {
  it("층 규칙(설계 4절 표)을 지킨다", () => expect(real.layer).toEqual([]));
  it("도메인 사이는 player→brawler, battle→brawler·event, statistics→brawler 만", () =>
    expect(real.domain).toEqual([]));
  it("순환 import 가 없다", () => expect(real.cycles).toEqual([]));
  it('"use client" 파일은 domains/*/api 의 값을 import 하지 않는다(import type 은 허용)', () =>
    expect(real.useClient).toEqual([]));
  it("useSearchParams 는 src/features/search/HeaderSearchField.tsx 만", () =>
    expect(real.searchParams).toEqual([]));
  it("같은 HTML 을 내보내는 주소의 page.tsx 는 searchParams 를 읽지 않는다", () => expect(real.sharedHtml).toEqual([]));
  it("domains 의 react · react-query 는 queries.ts 만", () =>
    expect(real.domainFiles).toEqual([]));
  it("lib 의 next import 는 src/lib/http/rethrow.ts 의 next/navigation 만", () =>
    expect(real.libNext).toEqual([]));
  it("shared 는 웹에 기대지 않고, 함께 읽는 코드는 shared 에만 있다", () => expect(real.shared).toEqual([]));
});

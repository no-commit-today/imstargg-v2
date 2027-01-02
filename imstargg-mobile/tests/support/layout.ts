/**
 * 옆으로 넘친 것, … 로 줄어든 글, 버튼과 링크와 탭, 펼친 전투 안에서 두 줄로 꺾인 글, 입력 칸에서 잘린 안내 글.
 * 화면 끝만 보면 카드가 가린 넘침이 보이지 않아, 요소마다 바로 위 상자의 안쪽 끝에 견준다.
 * 먼저 글자에 기기의 기본값을 입힌다. 입힌 것은 화면을 다시 열 때까지 남는다.
 * 브라우저 안에서 돈다(`page.evaluate`). 바깥 이름을 쓰지 않는다.
 */
export async function overflowing(): Promise<string[]> {
  // 미리보기는 글꼴을 뒤에서 받는다. 받기 전에는 대신 쓰는 글꼴의 폭이 재진다
  await document.fonts.ready;
  // 기기의 글자는 flexShrink 를 준 것만 줄고, 기준 폭은 부모의 폭까지다. 브라우저의 글자는 가로줄에서 저절로 줄어 넘침이 가려진다.
  // 글자의 클래스는 빌드가 정하므로 글을 가진 요소에서 읽는다. `:where` 라 부품이 준 값이 이긴다
  const written = [...document.body.querySelectorAll('[class*="css-"]')].filter((el) => [...el.childNodes].some((node) => node instanceof Text));
  const letters = [...new Set(written.flatMap((el) => [...el.classList].filter((one) => one.startsWith("css-")).map((one) => `.${one}`)))].join(", ");
  if (!letters) return ["기기의 기본값을 입힐 글자를 찾지 못했다"];
  const native = document.getElementById("native-text") ?? document.head.appendChild(Object.assign(document.createElement("style"), { id: "native-text" }));
  native.textContent = `:where(${letters}) { flex-shrink: 0; max-width: 100% }`;
  // 잰 폭으로 다시 그리는 부품을 기다린다
  await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));

  const out = new Set<string>();
  const screenWidth = document.documentElement.clientWidth;
  const text = (el: Element) => (el.textContent ?? "").trim();
  const where = (el: Element) => el.closest("[data-testid]")?.getAttribute("data-testid") ?? "";
  const name = (el: Element) => `${where(el)} "${text(el).slice(0, 20)}"`;
  const scrollsAside = (el: Element) => /auto|scroll/.test(getComputedStyle(el).overflowX);
  const insideScroller = (el: Element) => {
    for (let up = el.parentElement; up; up = up.parentElement) if (scrollsAside(up) && up.scrollWidth > up.clientWidth) return true;
    return false;
  };
  const px = parseFloat;
  const line = document.createRange();
  /** 한 줄로 놓은 글이 칸보다 긴가. scrollWidth 는 정수로 반올림되어 1 이 안 되게 넘친 것을 놓친다. 0.02 는 브라우저가 자리를 재는 눈금(1/64)이다. */
  const isLineCut = (el: Element, { paddingLeft, paddingRight }: CSSStyleDeclaration) => {
    line.selectNodeContents(el);
    return line.getBoundingClientRect().width > el.getBoundingClientRect().width - px(paddingLeft) - px(paddingRight) + 0.02;
  };

  for (const el of document.body.querySelectorAll<HTMLElement>("*")) {
    if (!el.checkVisibility({ visibilityProperty: true }) || el.closest("svg")) continue;
    const style = getComputedStyle(el);
    const box = el.getBoundingClientRect();
    if (box.bottom < -1000) continue; // 화면 밖으로 치운 것
    if (box.width <= 1 || !box.height) continue; // 1px 는 읽기 전용 글자다

    const isCut = () => (style.webkitLineClamp === "none" ? isLineCut(el, style) : el.scrollHeight > el.clientHeight + 1);
    if (style.textOverflow === "ellipsis" && isCut()) out.add(`말줄임 ${where(el)} "${text(el)}"`);
    if ((box.right > screenWidth + 0.5 || box.left < -0.5) && !insideScroller(el)) out.add(`화면 밖 ${name(el)} ${box.left.toFixed(1)} ~ ${box.right.toFixed(1)}`);

    if (style.position === "absolute" || style.position === "fixed" || style.display === "inline") continue;
    const parent = el.parentElement!;
    const inner = getComputedStyle(parent);
    if (scrollsAside(parent) || inner.display === "contents") continue;
    const outer = parent.getBoundingClientRect();
    // 화면 끝까지 뻗게 음수 여백을 준 줄은 그만큼 나가도 된다
    const left = outer.left + px(inner.paddingLeft) + px(inner.borderLeftWidth) + Math.min(0, px(style.marginLeft));
    const right = outer.right - px(inner.paddingRight) - px(inner.borderRightWidth) - Math.min(0, px(style.marginRight));
    const over = Math.max(left - box.left, box.right - right);
    if (over > 0.5) out.add(`칸 밖 ${name(el)} ${over.toFixed(1)}px`);
  }

  // 자리가 모자란 글은 넘치지 않고 다음 줄로 내려가 위의 셈에 걸리지 않는다
  for (const el of document.body.querySelectorAll('[role="button"] *, [role="link"] *, [role="radio"] *, [role="tab"] *, [data-testid="battle-detail"] *')) {
    for (const node of el.childNodes) {
      if (!(node instanceof Text)) continue;
      line.selectNodeContents(node);
      if (new Set([...line.getClientRects()].map(({ y }) => y)).size > 1) out.add(`줄바꿈 ${where(el)} "${node.data}"`);
    }
  }

  // 입력 칸은 긴 안내 글을 표시 없이 자르고 scrollWidth 도 칸의 폭 그대로다
  const ink = document.createElement("canvas").getContext("2d")!;
  for (const el of document.body.querySelectorAll("input")) {
    const style = getComputedStyle(el);
    ink.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const room = el.clientWidth - px(style.paddingLeft) - px(style.paddingRight);
    if (!el.value && ink.measureText(el.placeholder).width > room + 0.5) out.add(`잘림 ${where(el)} "${el.placeholder}"`);
  }
  return [...out];
}

/**
 * 이 안에서 서로 겹친 글 · 그림 · 덩어리와, 채운 버튼의 상자에 걸친 것. `overflowing` 은 제 칸만 보아 겹침을 놓친다.
 * 글은 글자가 차지한 만큼만, 넘친 것을 자르는 상자 안에서는 보이는 만큼만 잰다. 그림뿐인 버튼은 상자를 그리지 않으므로 그림만 본다.
 * 색이 없는 글은 보지 않는다. 읽기만 하는 글이고, 보이는 것은 위에 겹친 그림이다(`GameText`).
 * `badges`(선택자)는 칸 위에 그림을 얹은 것이다. 그 안의 것끼리는 견주지 않는다.
 * 브라우저 안에서 돈다(`locator.evaluate`). 바깥 이름을 쓰지 않는다.
 */
export async function overlapping(root: Element, badges?: string): Promise<string[]> {
  await document.fonts.ready;
  type Box = Pick<DOMRect, "left" | "top" | "right" | "bottom">;
  const letters = (el: Element): Box => {
    const line = document.createRange();
    line.selectNodeContents(el);
    let { left, top, right, bottom }: Box = line.getBoundingClientRect();
    for (let up: Element | null = el; up && root.contains(up); up = up.parentElement) {
      if (getComputedStyle(up).overflowX === "visible") continue;
      const clip = up.getBoundingClientRect();
      [left, top, right, bottom] = [Math.max(left, clip.left), Math.max(top, clip.top), Math.min(right, clip.right), Math.min(bottom, clip.bottom)];
    }
    return { left, top, right, bottom };
  };
  const isClear = (color: string) => /^rgba\(.+, 0\)$/.test(color);
  const found: { el: Element; name: string; box: Box }[] = [];
  for (const el of root.querySelectorAll("*")) {
    if (!el.checkVisibility({ visibilityProperty: true }) || el.parentElement!.closest("svg")) continue;
    const style = getComputedStyle(el);
    const painted = !isClear(style.backgroundColor);
    const button = el.closest('[role="button"], [role="link"]');
    const add = (name: string, box: Box = el.getBoundingClientRect()) => found.push({ el, name, box });
    if (el instanceof SVGElement || el instanceof HTMLImageElement) add("그림");
    else if ([...el.childNodes].some((node) => node instanceof Text && node.data.trim())) {
      if (!isClear(style.color)) add(`"${el.textContent}"`, letters(el));
    } else if (painted && button) add(`버튼 "${button.textContent}"`);
    else if (painted && !el.childElementCount) add("덩어리");
  }
  /** 두 것을 함께 담은 배지가 있는가. 배지 안에 또 배지(읽는 이름이 있는 그림)가 있다. */
  const inBadge = (one: Element, other: Element) => {
    if (!badges) return false;
    for (let badge = one.closest(badges); badge; badge = badge.parentElement!.closest(badges)) if (badge.contains(other)) return true;
    return false;
  };
  return found.flatMap((one, i) =>
    found.slice(i + 1).flatMap((other) => {
      if (one.el.contains(other.el) || other.el.contains(one.el)) return [];
      const [aside, down] = [Math.min(one.box.right, other.box.right) - Math.max(one.box.left, other.box.left), Math.min(one.box.bottom, other.box.bottom) - Math.max(one.box.top, other.box.top)];
      if (aside <= 0.5 || down <= 0.5) return [];
      // 선택자로 찾는 것은 느려 겹친 것만 본다
      if (inBadge(one.el, other.el)) return [];
      return [`${one.name} × ${other.name} ${aside.toFixed(1)} × ${down.toFixed(1)}`];
    }),
  );
}

type Side = "top" | "right" | "bottom" | "left";
type Fiber = { tag: number; return: Fiber | null; memoizedProps: { hitSlop?: number | Partial<Record<Side, number>> | null } | null };

/**
 * 누르는 범위(보이는 크기 + hitSlop). react-native-web 은 hitSlop 을 DOM 에 남기지 않아 React 의 props 에서 읽는다.
 * 안드로이드의 규칙(TouchTargetHelper)대로 셈한다: 넘친 것을 자르는 조상의 밖은 닿지 않고, 겹치면 위에 그린 것이 받는다.
 * 위에 그린 것은 zIndex 가 크거나, 같으면 뒤에 오는 것이다. 덮이고 남은 자리에서는 짧은 변이 가장 긴 네모를 낸다.
 * 더 밀어야 다 보이는 것과 창이 덮은 뒤 화면(aria-hidden)은 내지 않는다. 밀 수 없는데 잘린 것은 잘린 크기로 낸다.
 * 글 속의 링크는 줄의 높이 그대로라 내지 않는다(design-system 의 README).
 * 글꼴을 기다리지 않는다. 화면을 막 열었으면 `overflowing` 뒤에 부른다.
 */
export function touchTargets(): { name: string; left: number; top: number; right: number; bottom: number; width: number; height: number }[] {
  const HOST = 5; // React 가 화면 요소에 붙이는 번호(HostComponent)
  const found = [...document.body.querySelectorAll<HTMLElement>('[tabindex="0"], a[href], button, input, textarea')].filter((el) =>
    el.checkVisibility({ visibilityProperty: true }),
  );
  const slopOf = (el: Element) => {
    const key = Object.keys(el).find((name) => name.startsWith("__reactFiber$"))!;
    let fiber = (el as unknown as Record<string, Fiber>)[key]!.return;
    while (fiber && fiber.tag !== HOST && fiber.memoizedProps?.hitSlop == null) fiber = fiber.return;
    const slop = fiber?.tag === HOST ? null : fiber?.memoizedProps?.hitSlop;
    return (side: Side) => (typeof slop === "number" ? slop : (slop?.[side] ?? 0));
  };

  const areas = found.map((el) => {
    const shown = el.getBoundingClientRect();
    const slop = slopOf(el);
    const area = { left: shown.left - slop("left"), top: shown.top - slop("top"), right: shown.right + slop("right"), bottom: shown.bottom + slop("bottom") };
    let skipped = shown.bottom < -1000 || !!el.closest('[aria-hidden="true"]') || getComputedStyle(el).display === "inline"; // 화면 밖으로 치운 것 · 덮인 것 · 글 속의 링크
    for (let up = el.parentElement; up; up = up.parentElement) {
      const { overflowX, overflowY } = getComputedStyle(up);
      if (overflowX === "visible") continue;
      const clip = up.getBoundingClientRect();
      const [aside, down] = [overflowX, overflowY].map((overflow) => /auto|scroll/.test(overflow));
      // 쪽마다 아직 더 밀 수 있는 길이. 잘린 쪽으로 더 밀 수 있으면 지금은 재지 않는다
      const [left, right] = aside ? [up.scrollLeft, up.scrollWidth - up.clientWidth - up.scrollLeft] : [0, 0];
      const [top, bottom] = down ? [up.scrollTop, up.scrollHeight - up.clientHeight - up.scrollTop] : [0, 0];
      skipped ||= (area.left < clip.left && left > 1) || (area.right > clip.right && right > 1) || (area.top < clip.top && top > 1) || (area.bottom > clip.bottom && bottom > 1);
      area.left = Math.max(area.left, clip.left);
      area.top = Math.max(area.top, clip.top);
      area.right = Math.max(area.left, Math.min(area.right, clip.right));
      area.bottom = Math.max(area.top, Math.min(area.bottom, clip.bottom));
    }
    return { ...area, skipped };
  });

  const zIndex = (el: Element) => Number(getComputedStyle(el).zIndex) || 0;
  /** 겹친 둘 가운데 other 가 위인가. 둘이 갈라지는 형제끼리 견준다. */
  const isUnder = (el: Element, other: Element) => {
    let [one, two] = [el, other];
    while (!one.parentElement!.contains(other)) one = one.parentElement!;
    while (two.parentElement !== one.parentElement) two = two.parentElement!;
    return zIndex(one) === zIndex(two) ? !!(one.compareDocumentPosition(two) & Node.DOCUMENT_POSITION_FOLLOWING) : zIndex(two) > zIndex(one);
  };
  const shorter = (box: { left: number; top: number; right: number; bottom: number }) => Math.min(box.right - box.left, box.bottom - box.top);

  return found.flatMap((el, i) => {
    const { skipped, ...area } = areas[i]!;
    if (skipped) return [];
    let box = area;
    found.forEach((other, j) => {
      const over = areas[j]!;
      const apart = over.left >= box.right || over.right <= box.left || over.top >= box.bottom || over.bottom <= box.top;
      if (apart || el.contains(other) || other.contains(el) || !isUnder(el, other)) return;
      const rest = [
        { ...box, right: Math.max(box.left, over.left) },
        { ...box, left: Math.min(box.right, over.right) },
        { ...box, bottom: Math.max(box.top, over.top) },
        { ...box, top: Math.min(box.bottom, over.bottom) },
      ];
      box = rest.reduce((best, one) => (shorter(one) > shorter(best) ? one : best));
    });
    const name = el.getAttribute("aria-label") ?? el.textContent ?? "";
    return [{ name, ...box, width: box.right - box.left, height: box.bottom - box.top }];
  });
}

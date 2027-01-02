type Box = { x: number; y: number; width: number; height: number };

/**
 * 보드의 DOM 과 react-native-web 의 DOM 을 같은 방법으로 잰 값. 자리는 모두 부품의 왼쪽 위에서 잰다.
 * opacity 는 부품의 뿌리부터 곱한 값이다. radius 는 왼쪽 위부터 시계 방향이다.
 */
export type Measured = {
  width: number;
  height: number;
  /** 바탕과 테두리. 그리는 차례대로. 한 요소가 둘 다 칠하면 둘로 나눈다. */
  fills: (Box & { radius: number[]; color: string; opacity: number })[];
  /** 보이는 글자 한 줄씩. 투명한 글자는 세지 않는다. 입력 칸은 적은 값이나 안내 글 하나이고, 글을 적을 수 있는 폭(room)도 잰다. 여러 줄 칸은 적은 글 전체가 하나이고 자리는 첫 줄의 것이다. */
  texts: { text: string; x: number; width: number; room?: number; baseline: number; size: number; weight: string; color: string; opacity: number }[];
  /** 아이콘(svg)과 그림(img). */
  marks: (Box & { type: string; color: string; opacity: number })[];
};

/** 브라우저 안에서 돈다(`locator.evaluate`). 바깥 이름을 쓰지 않는다. */
export function measure(root: Element): Measured {
  const origin = root.getBoundingClientRect();
  const ink = document.createElement("canvas").getContext("2d")!;
  const out: Measured = { width: origin.width, height: origin.height, fills: [], texts: [], marks: [] };
  const clear = (color: string) => /^rgba\(.+, 0\)$/.test(color);
  /** 읽기 전용 글자(isg-sr)는 clip-path 로 가린다. */
  const hidden = (el: Element) =>
    !el.checkVisibility({ visibilityProperty: true, opacityProperty: true }) || getComputedStyle(el).clipPath === "inset(50%)";
  const place = (box: DOMRect | Box) => ({ x: box.x - origin.x, y: box.y - origin.y, width: box.width, height: box.height });

  /** 네 변이 같으면 하나로, 다르면 있는 변만. 시안은 안쪽 그림자로도 테두리를 그린다. 위로 민 그림자는 아래 변이다. */
  const borderOf = (style: CSSStyleDeclaration) => {
    const inset = /^(rgba?\(.+?\)) 0px (?:-(\S+)|0px) 0px (\S+) inset$/.exec(style.boxShadow);
    if (inset && !clear(inset[1]!)) return inset[2] ? `bottom ${inset[2]} solid ${inset[1]}` : `${inset[3]} solid ${inset[1]}`;
    const sides = ["top", "right", "bottom", "left"].map((side) => {
      const [width, line, color] = ["width", "style", "color"].map((name) => style.getPropertyValue(`border-${side}-${name}`)) as [string, string, string];
      return parseFloat(width) && line !== "none" && !clear(color) ? { side, line: `${width} ${line} ${color}` } : null;
    });
    const drawn = sides.filter((side) => side !== null);
    if (drawn.length === 4 && new Set(drawn.map(({ line }) => line)).size === 1) return drawn[0]!.line;
    return drawn.map(({ side, line }) => `${side} ${line}`).join(" · ");
  };
  const fill = (style: CSSStyleDeclaration, box: DOMRect | Box, opacity: number) => {
    const corners = [style.borderTopLeftRadius, style.borderTopRightRadius, style.borderBottomRightRadius, style.borderBottomLeftRadius];
    // 둥근 끝은 999 든 50% 든 높이의 반이면 같은 모양이다
    const at = { ...place(box), radius: corners.map((corner) => Math.min(parseFloat(corner), box.height / 2)), opacity };
    if (!clear(style.backgroundColor)) out.fills.push({ ...at, color: style.backgroundColor });
    const border = borderOf(style);
    if (border) out.fills.push({ ...at, color: border });
  };
  /** ::before · ::after 는 DOM 에 상자가 없다. 계산된 자리와 변형으로 셈한다. */
  const pseudo = (el: Element, name: string, opacity: number) => {
    const style = getComputedStyle(el, name);
    if (style.content === "none" || style.position !== "absolute" || style.visibility === "hidden") return;
    const host = el.getBoundingClientRect();
    const [left, top, width, height] = [style.left, style.top, style.width, style.height].map(parseFloat) as [number, number, number, number];
    const { a, b, c, d } = new DOMMatrix(style.transform === "none" ? "" : style.transform);
    const [w, h] = [Math.abs(a * width) + Math.abs(c * height), Math.abs(b * width) + Math.abs(d * height)];
    fill(style, { x: host.x + left + (width - w) / 2, y: host.y + top + (height - h) / 2, width: w, height: h }, opacity * Number(style.opacity));
  };
  const letters = (text: string, style: CSSStyleDeclaration) => {
    ink.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    ink.letterSpacing = style.letterSpacing === "normal" ? "0px" : style.letterSpacing;
    return ink.measureText(text);
  };
  const look = (style: CSSStyleDeclaration, opacity: number) => ({ size: parseFloat(style.fontSize), weight: style.fontWeight, color: style.color, opacity });
  const write = (node: Text, style: CSSStyleDeclaration, opacity: number) => {
    const text = node.data.trim();
    if (!text || clear(style.color)) return;
    const range = document.createRange();
    range.selectNodeContents(node);
    const ascent = letters(text, style).fontBoundingBoxAscent;
    let last: number | null = null;
    for (const line of range.getClientRects()) {
      const { x, y, width } = place(line);
      // 줄이 넘어갈 때 끝에 걸린 빈칸은 같은 줄에 따로 나온다. 시안은 이 빈칸을 없애고 react-native-web 은 남긴다
      if (!width || y === last) continue;
      last = y;
      out.texts.push({ text, x, width, baseline: y + ascent, ...look(style, opacity) });
    }
  };
  /** 입력 칸의 글은 글자 노드가 없다. 값이 비면 안내 글이 보이고, 글은 여백을 뺀 칸의 높이 가운데에 놓인다. */
  const writeInput = (el: HTMLInputElement, style: CSSStyleDeclaration, opacity: number) => {
    const text = el.value || el.placeholder;
    if (!text) return;
    const shown = el.value ? style : getComputedStyle(el, "::placeholder");
    const { width, fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = letters(text, shown);
    const [top, right, bottom, left] = ["top", "right", "bottom", "left"].map(
      (side) => parseFloat(style.getPropertyValue(`padding-${side}`)) + parseFloat(style.getPropertyValue(`border-${side}-width`)),
    ) as [number, number, number, number];
    const box = place(el.getBoundingClientRect());
    const middle = box.y + (top + box.height - bottom) / 2;
    const faded = el.value ? opacity : opacity * Number(shown.opacity);
    out.texts.push({ text, x: box.x + left, width, room: box.width - left - right, baseline: middle + (ascent - descent) / 2, ...look(shown, faded) });
  };

  /** 여러 줄 칸의 줄마다의 자리는 읽을 수 없다. 글과 글자와 폭이 같으면 같은 자리에서 꺾인다. */
  const writeLines = (el: HTMLTextAreaElement, style: CSSStyleDeclaration, opacity: number) => {
    if (!el.value) return;
    const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = letters(el.value, style);
    const [top, left, right, line] = [style.paddingTop, style.paddingLeft, style.paddingRight, style.lineHeight].map(parseFloat) as [number, number, number, number];
    const box = place(el.getBoundingClientRect());
    const room = box.width - left - right;
    out.texts.push({ text: el.value, x: box.x + left, width: room, room, baseline: box.y + top + (line + ascent - descent) / 2, ...look(style, opacity) });
  };

  /** 외곽선 글자는 같은 글을 겹쳐 그린다. 맨 위의 채움이 시안의 글자 하나와 같은 자리다. */
  const writeSvg = (el: SVGTextElement, opacity: number) => {
    const { x, y } = el.getStartPositionOfChar(0).matrixTransform(el.getScreenCTM()!);
    const style = getComputedStyle(el);
    out.texts.push({ text: el.textContent, x: x - origin.x, width: el.getComputedTextLength(), baseline: y - origin.y, ...look(style, opacity), color: style.fill });
  };

  const visit = (el: Element, above: number) => {
    if (hidden(el)) return;
    const style = getComputedStyle(el);
    const opacity = above * Number(style.opacity);
    const written = el instanceof SVGElement ? [...el.querySelectorAll("text")].at(-1) : null;
    if (written) return writeSvg(written, opacity);
    if (el instanceof SVGElement || el instanceof HTMLImageElement) {
      const shape = el.querySelector("path, circle, line, polyline, rect");
      const drawn = shape && getComputedStyle(shape);
      out.marks.push({ type: el.tagName.toLowerCase(), ...place(el.getBoundingClientRect()), color: drawn ? `선 ${drawn.stroke} · 채움 ${drawn.fill}` : "", opacity });
      return;
    }
    fill(style, el.getBoundingClientRect(), opacity);
    if (el instanceof HTMLInputElement) return writeInput(el, style, opacity);
    if (el instanceof HTMLTextAreaElement) return writeLines(el, style, opacity);
    pseudo(el, "::before", opacity);
    for (const node of el.childNodes) {
      if (node instanceof Element) visit(node, opacity);
      else if (node instanceof Text) write(node, style, opacity);
    }
    pseudo(el, "::after", opacity);
  };
  visit(root, 1);
  return out;
}

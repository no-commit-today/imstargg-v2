import { render, screen } from "@testing-library/react-native";
import { HighlightText } from "./HighlightText";
import { colors, textStyles } from "./tokens";

type Look = (typeof textStyles)[keyof typeof textStyles];
const look = ({ fontSize, lineHeight, fontWeight }: Look, color: string) => ({ fontSize, lineHeight, fontWeight, color });
/** 바깥 글과 그 안의 조각들. */
const outer = () => screen.root!;
const pieces = () => outer().children;

test("맞은 첫 부분만 굵다. 대소문자는 가리지 않고 글자는 원문 그대로다", async () => {
  await render(<HighlightText type="body-compact-strong" text="ColtLover" query=" colt " />);
  expect(screen.getByText("Colt")).toHaveStyle(look(textStyles.mark, colors.ink));
  expect(outer()).toHaveTextContent("ColtLover");
  expect(outer()).toHaveStyle(look(textStyles["body-compact-strong"], colors["ink-2"]));
  expect(pieces()).toHaveLength(2);
});

// 소문자로 바꾸면 두 글자가 되는 글자다
test("소문자로 바꾸면 길어지는 글자를 찾아도 찾은 글자만 굵다", async () => {
  await render(<HighlightText type="body-compact" text="İpekSu" query="İpek" />);
  expect(pieces()).toEqual([screen.getByText("İpek"), "Su"]);
});

test.each(["body-compact-strong", "body-compact", "data", "caption"] as const)("맞은 글자의 크기와 줄 높이는 바깥 글과 같다: %s", async (type) => {
  await render(<HighlightText type={type} text="콜트장인" query="콜트" />);
  const { fontSize, lineHeight } = textStyles[type];
  expect(screen.getByText("콜트")).toHaveStyle({ fontSize, lineHeight });
});

test("같은 글자가 또 있어도 하나만 굵다", async () => {
  await render(<HighlightText type="body-compact" text="콜트와 콜트" query="콜트" />);
  expect(outer()).toHaveTextContent("콜트와 콜트");
  expect(pieces()).toEqual([screen.getByText("콜트"), "와 콜트"]);
});

test.each(["body-compact-strong", "body-compact"] as const)("검색어가 비었거나 없으면 이름은 `ink` 한 가지다: %s", async (type) => {
  await render(<HighlightText type={type} text="콜트러버" query="" />);
  for (const query of ["", "  ", "쉘리"]) {
    await screen.rerender(<HighlightText type={type} text="콜트러버" query={query} />);
    expect(pieces()).toEqual(["콜트러버"]);
    expect(outer()).toHaveStyle(look(textStyles[type], colors.ink));
  }
});

test.each(["body-compact-strong", "body-compact"] as const)("맞으면 이름의 나머지가 `ink-2` 로 물러난다: %s", async (type) => {
  await render(<HighlightText type={type} text="명사수콜트장인" query="콜트" />);
  expect(outer()).toHaveStyle(look(textStyles[type], colors["ink-2"]));
  expect(screen.getByText("콜트")).toHaveStyle(look(textStyles.mark, colors.ink));
  expect(pieces()).toEqual(["명사수", screen.getByText("콜트"), "장인"]);
});

test.each([["data", "data-mark"], ["caption", "caption-mark"]] as const)("작은 줄은 맞지 않아도 `ink-3` 이다: %s", async (type, mark) => {
  await render(<HighlightText type={type} text="#2PQ9L8YV" query="" />);
  expect(outer()).toHaveStyle(look(textStyles[type], colors["ink-3"]));
  await screen.rerender(<HighlightText type={type} text="#2PQ9L8YV · 마스터 II" query="#2PQ9L8YV" />);
  expect(outer()).toHaveStyle(look(textStyles[type], colors["ink-3"]));
  expect(screen.getByText("#2PQ9L8YV")).toHaveStyle(look(textStyles[mark], colors.ink));
});

test("`#태그` 는 통째로 굵고 뒤의 글은 그대로다", async () => {
  await render(<HighlightText type="data" text="#2PQ9L8YV · 멤버 27/30" query="#2pq9l8yv" />);
  expect(pieces()).toEqual([screen.getByText("#2PQ9L8YV"), " · 멤버 27/30"]);
});

test.each(["아주", ""])("길면 한 줄에서 끝을 줄인다: '%s'", async (query) => {
  await render(<HighlightText type="body-compact" text="이름이 아주 긴 플레이어" query={query} style={{ flexShrink: 1 }} />);
  expect(outer().props).toMatchObject({ numberOfLines: 1, ellipsizeMode: "tail" });
  expect(outer()).toHaveStyle({ flexShrink: 1 });
});

import { render, screen, userEvent } from "@testing-library/react-native";
import { Button } from "./Button";
import { PageState, StateView } from "./StateView";
import { Text } from "./Text";
import { colors } from "./tokens";

/** 그린 그림의 경로. */
const pictures = () => screen.container.queryAll((node) => String(node.type).includes("ExpoImage")).map((node) => node.props.recyclingKey);
/** 바뀌면 스스로 읽히는 자리. RN 의 Text 는 aria-live 를 버리고, 안드로이드는 자리만 잡는 View 를 만들지 않으므로 반드시 만들게 한 View 만 센다. */
const live = () => screen.container.queryAll(({ type, props }) => type === "View" && props["aria-live"] === "polite" && props.collapsable === false);

describe("목록이나 표 자리의 상태", () => {
  // 디자인 시스템 StateView 의 표
  test.each([
    ["error", "leon_phew_pin.png"],
    ["empty", "poco_sad_pin.png"],
    ["no-result", "shelly_phew_pin.png"],
    ["insufficient", "8bit_sad_pin.png"],
    ["preparing", "sandy_pin.png"],
    ["unsupported", "mortis_facepalm_pin.png"],
    ["offline", "gus_sad_pin.png"],
  ] as const)("%s 의 핀은 늘 같고 따로 읽히지 않는다", async (type, pin) => {
    await render(<StateView type={type} message="데이터가 부족해요" />);
    expect(pictures()).toEqual([`/assets/${pin}`]);
    expect(screen.queryByRole("img")).toBeNull();
  });

  test("상태 문구가 `aria-live` 다", async () => {
    await render(<StateView type="no-result" message="이 유형의 전투가 없어요" />);
    expect(live()).toHaveLength(1);
    expect(live()[0]).toHaveTextContent("이 유형의 전투가 없어요");
    // 띄어쓰기 없이 긴 검색어가 문구에 들어와도 카드 안에서 꺾인다
    expect(live()[0]).toHaveStyle({ maxWidth: "100%" });
  });

  test("할 일이 있으면 버튼이 눌린다", async () => {
    const onPress = jest.fn();
    const action = <Button variant="secondary" onPress={onPress}>다시 시도</Button>;
    await render(<StateView type="error" message="전투 기록을 불러오지 못했어요" action={action} />);
    await userEvent.press(screen.getByRole("button", { name: "다시 시도" }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});

describe("화면 전체의 상태", () => {
  test.each([
    ["not-found", "edgar_sad_pin.png"],
    ["no-record", "otis_pin.png"],
    ["load-failed", "leon_phew_pin.png"],
    ["missing", "spike_facepalm_pin.png"],
    ["error", "crow_phew_pin.png"],
    ["offline", "gus_sad_pin.png"],
    ["update", "pam_pin.webp"],
  ] as const)("%s 의 핀은 늘 같고 따로 읽히지 않는다", async (type, pin) => {
    await render(<PageState type={type} title="문제가 발생했어요" />);
    expect(pictures()).toEqual([`/assets/${pin}`]);
    expect(screen.queryByRole("img")).toBeNull();
  });

  test("제목이 머리글이고, 태그와 상태 줄은 있을 때만 있다", async () => {
    await render(<PageState type="no-record" title="플레이어 기록이 아직 없어요" />);
    expect(screen.getByRole("heading", { name: "플레이어 기록이 아직 없어요" })).toBeOnTheScreen();
    expect(screen.queryByText("#2PQ9L8YV")).toBeNull();
    expect(live()).toHaveLength(0);
  });

  test("404 · 태그 · 제목 · 검색 칸 · 버튼 · 상태 줄 · 나머지 차례다", async () => {
    await render(
      <PageState
        type="load-failed"
        code="404"
        tag="#2PQ9L8YV"
        title="플레이어 기록이 아직 없어요"
        search={<Text type="field">검색 칸</Text>}
        status="불러오지 못했어요"
        actions={<Button variant="primary" onPress={jest.fn()}>다시 시도</Button>}
      >
        <Text type="caption">태그 찾는 법</Text>
      </PageState>,
    );
    expect(screen.getAllByText(/./, { includeHiddenElements: true }).map((node) => node.props.children)).toEqual([
      "404",
      "#2PQ9L8YV",
      "플레이어 기록이 아직 없어요",
      "검색 칸",
      "다시 시도",
      "불러오지 못했어요",
      "태그 찾는 법",
    ]);
  });

  test("상태 줄이 `aria-live` 다", async () => {
    await render(<PageState type="load-failed" title="플레이어 기록이 아직 없어요" status="불러오지 못했어요" />);
    expect(live()).toHaveLength(1);
    expect(live()[0]).toHaveTextContent("불러오지 못했어요");
    expect(screen.getByText("불러오지 못했어요")).toHaveStyle({ color: colors.down });
  });

  test("`live` 인 제목만 바뀔 때 읽힌다", async () => {
    await render(<PageState type="missing" live title="게임에 없는 플레이어 태그예요" />);
    expect(live()).toHaveLength(1);
    expect(live()[0]).toContainElement(screen.getByRole("heading", { name: "게임에 없는 플레이어 태그예요" }));
    await render(<PageState type="error" title="문제가 발생했어요" />);
    expect(live()).toHaveLength(0);
  });

  test("404 는 읽지 않는다", async () => {
    await render(<PageState type="not-found" code="404" title="페이지를 찾을 수 없어요" />);
    expect(screen.queryByText("404")).toBeNull();
    expect(screen.getByText("404", { includeHiddenElements: true })).toHaveStyle({ fontSize: 12, fontWeight: 600, color: colors["ink-3"] });
  });

  test("검색 칸은 폭을 채우되 400 까지다", async () => {
    await render(<PageState type="missing" title="게임에 없는 플레이어 태그예요" search={<Text type="field">검색 칸</Text>} />);
    expect(screen.getByText("검색 칸").parent).toHaveStyle({ flexDirection: "row", gap: 8, width: "100%", maxWidth: 400 });
  });
});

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

  test("위에서부터 태그 · 제목 · 버튼 · 상태 줄 · 나머지 차례이고, 상태 줄이 `aria-live` 다", async () => {
    await render(
      <PageState
        type="load-failed"
        tag="#2PQ9L8YV"
        title="플레이어 기록이 아직 없어요"
        status="불러오지 못했어요"
        actions={<Button variant="primary" onPress={jest.fn()}>다시 시도</Button>}
      >
        <Text type="caption">태그 찾는 법</Text>
      </PageState>,
    );
    expect(screen.getAllByText(/./).map((node) => node.props.children)).toEqual([
      "#2PQ9L8YV",
      "플레이어 기록이 아직 없어요",
      "다시 시도",
      "불러오지 못했어요",
      "태그 찾는 법",
    ]);
    expect(live()).toHaveLength(1);
    expect(live()[0]).toHaveTextContent("불러오지 못했어요");
    expect(screen.getByText("불러오지 못했어요")).toHaveStyle({ color: colors.down });
  });
});

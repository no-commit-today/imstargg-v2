import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { useEffect, type ComponentProps } from "react";
import { Dimensions, Pressable, StyleSheet } from "react-native";
import { Text } from "~/ds/Text";
import { renderScreen } from "../../../tests/setup/render";
import { isRenewalBelow } from "./isRenewalBelow";
import { ProfileHero, ProfileRecord, WaitingLine, WaitingRecord } from "./ProfileHero";

/** 이 폭과 글자 배율의 기기로 바꾼다. */
const setDevice = (width: number, fontScale = 1) => Dimensions.set({ window: { ...Dimensions.get("window"), width, fontScale } });
/** 그려진 차례의 글. */
const texts = () => screen.container.queryAll(({ type }) => type === "Text").map(({ children }) => children.join(""));

const Hero = (props: Partial<ComponentProps<typeof ProfileHero>>) => (
  <ProfileHero
    face={null}
    name="HelloWorld"
    tag="#88J8Q9RPV"
    copy={<Text type="caption">복사</Text>}
    button={<Text type="caption">전적 갱신</Text>}
    status={(align) => <Text type="caption">{align}</Text>}
    records={[]}
    {...props}
  />
);

describe("갱신이 얼굴 아래로 내려가는 폭과 글자 배율", () => {
  test("360 은 1.12배부터, 375 는 1.2배부터, 393 은 1.29배부터 아래이고 402 이상은 1.3배도 옆이다", () => {
    for (const [width, scale] of [[360, 1.12], [375, 1.2], [393, 1.29]] as const) {
      expect(isRenewalBelow(width, scale)).toBe(true);
      expect(isRenewalBelow(width, scale - 0.01)).toBe(false);
    }
    expect(isRenewalBelow(402, 1.3)).toBe(false);
    expect(isRenewalBelow(412, 1.3)).toBe(false);
  });

  test("넓은 화면은 600 으로 셈한다", () => {
    expect(isRenewalBelow(800, 2.5)).toBe(true);
    expect(isRenewalBelow(800, 1.3)).toBe(false);
  });
});

test("좁고 글자가 크면 이름 · 태그 · 버튼 · 문구 차례이고 문구는 왼쪽이다", async () => {
  setDevice(360, 1.3);
  await renderScreen(<Hero chip={<Text type="caption">가입 가능</Text>} />);
  expect(texts()).toEqual(["HelloWorld", "#88J8Q9RPV", "복사", "가입 가능", "전적 갱신", "left"]);
});

test("넓으면 버튼이 이름 옆이고 문구는 오른쪽이다", async () => {
  await renderScreen(<Hero chip={<Text type="caption">가입 가능</Text>} />);
  expect(texts()).toEqual(["HelloWorld", "전적 갱신", "#88J8Q9RPV", "복사", "가입 가능", "right"]);
});

test("문구가 아무리 길어도 갈래는 바뀌지 않는다", async () => {
  const long = "갱신하지 못했어요 최근 업데이트: 2026.10.03 갱신하지 못했어요 최근 업데이트: 2026.10.03";
  const status = (align: string) => <Text type="caption">{`${align} ${long}`}</Text>;
  setDevice(360);
  await renderScreen(<Hero tag="#2QQQ0LQQ8U" status={status} />);
  expect(texts()).toEqual(["HelloWorld", "전적 갱신", "#2QQQ0LQQ8U", "복사", `right ${long}`]);
  await act(async () => setDevice(360, 1.3));
  expect(texts()).toEqual(["HelloWorld", "#2QQQ0LQQ8U", "복사", "전적 갱신", `left ${long}`]);
});

test("보는 중에 폭이나 글자 크기가 바뀌면 그 자리에서 다시 정하고 이름과 태그가 남는다", async () => {
  const created = jest.fn<void, [part: string]>();
  /** 새로 만들어질 때마다 적는다. 안에 상태를 둔 부품은 새로 만들어지면 그 상태를 잃는다. */
  function Part({ name }: { name: string }) {
    useEffect(() => created(name), [name]);
    return <Text type="caption">{name}</Text>;
  }
  setDevice(673);
  await renderScreen(
    <Hero
      face={<Part name="얼굴" />}
      copy={<Part name="복사" />}
      chip={<Part name="칩" />}
      button={<Part name="버튼" />}
      status={() => <Part name="문구" />}
      records={[<Part key="record" name="기록" />]}
      lines={<Part name="작은 줄" />}
    />,
  );
  const beside = ["얼굴", "HelloWorld", "버튼", "#88J8Q9RPV", "복사", "칩", "문구", "기록", "작은 줄"];
  const below = ["얼굴", "HelloWorld", "#88J8Q9RPV", "복사", "칩", "버튼", "문구", "기록", "작은 줄"];
  expect(texts()).toEqual(beside);
  const kept = [screen.getByText("HelloWorld"), screen.getByText("#88J8Q9RPV")];

  // 접는 휴대폰을 접는다
  await act(async () => setDevice(360, 1.3));
  expect(texts()).toEqual(below);
  // 글자만 되돌린다
  await act(async () => setDevice(360));
  expect(texts()).toEqual(beside);
  expect(screen.getByText("HelloWorld")).toBe(kept[0]);
  expect(screen.getByText("#88J8Q9RPV")).toBe(kept[1]);
  expect(created.mock.calls.flat().sort()).toEqual(["얼굴", "복사", "칩", "버튼", "문구", "기록", "작은 줄"].sort());
});

/** 덩어리의 폭과 높이. */
const blocks = () =>
  screen.container
    .queryAll(({ props }) => props["aria-hidden"] === true || props.accessibilityElementsHidden === true)
    .map(({ props }) => StyleSheet.flatten(props.style))
    .map(({ width, height }) => [width, height]);

test("모르는 이름은 덩어리이고 태그는 보인다", async () => {
  await renderScreen(<Hero name={null} copy={undefined} />);
  expect(screen.queryByRole("heading")).toBeNull();
  expect(texts()).toEqual(["전적 갱신", "#88J8Q9RPV", "right"]);
  expect(blocks()).toEqual([[120, 20]]);

  await screen.rerender(<Hero />);
  expect(screen.getByRole("heading", { name: "HelloWorld" })).toBeOnTheScreen();
});

test("기록 한 칸은 한 문장으로 읽히고 작은 줄은 따로 읽힌다", async () => {
  const openDescription = jest.fn();
  await renderScreen(
    <Hero
      records={[
        <ProfileRecord key="trophies" label="트로피" value="36,670" image="/assets/icon_trophy.webp">
          <Pressable role="button" aria-label="상위 % 설명" onPress={openDescription}><Text type="caption">상위 64.20%</Text></Pressable>
        </ProfileRecord>,
        <ProfileRecord key="fame" label="명성" value="태양 II" aside="66,242" />,
      ]}
    />,
  );
  const trophies = screen.getByLabelText("트로피, 36,670");
  expect(trophies.props.accessible).toBe(true);
  expect(within(trophies).queryByText("상위 64.20%")).toBeNull();
  await fireEvent.press(screen.getByRole("button", { name: "상위 % 설명" }));
  expect(openDescription).toHaveBeenCalledTimes(1);

  const fame = screen.getByLabelText("명성, 태양 II, 66,242");
  expect(within(fame).getByText("66,242")).toBeOnTheScreen();
  // 칸이 저마다 묶음이 아니면 안드로이드는 두 칸의 줄을 위에서부터 섞어 읽는다
  for (const record of [trophies, fame]) expect(record.parent!.parent).toHaveProp("collapsable", false);
});

test("좁은 칸에서는 값이 덜 커지고, 기다리는 자리도 같은 높이다", async () => {
  const valueOf = (text: string) => StyleSheet.flatten(screen.getByText(text).props.style);
  /** 값의 덩어리를 가운데에 둔 칸의 높이. */
  const waitingHeight = () => {
    const [block] = screen.container.queryAll(({ props }) => StyleSheet.flatten(props.style)?.width === 104);
    return StyleSheet.flatten(block!.parent!.props.style).height;
  };
  // 360 의 칸 안 폭은 146 이다. 그림 20 과 틈 4 를 뺀 자리에 '다이아몬드 III'(104)가 든다
  for (const [width, scale, valueScale] of [[412, 1, 1], [412, 1.3, 1.3], [360, 1.15, 1.15], [360, 1.3, 122 / 104], [320, 1.3, 1]] as const) {
    setDevice(width, scale);
    const { unmount } = await renderScreen(<Hero records={[<ProfileRecord key="value" label="경쟁전" value="다이아몬드 III" />, <WaitingRecord key="waiting" lines={[88]} />]} />);
    expect(valueOf("다이아몬드 III").lineHeight).toBeCloseTo(28 * valueScale);
    expect(waitingHeight()).toBeCloseTo(28 * valueScale);
    await unmount();
  }
});

test("모르는 기록의 이름은 덩어리이고, 작은 줄은 글자 한 줄의 높이다", async () => {
  setDevice(412, 1.3);
  await renderScreen(<Hero records={[<WaitingRecord key="known" label="트로피" lines={[88, 72]} />, <WaitingRecord key="unknown" lines={[]} />]} lines={<WaitingLine width={232} />} />);
  expect(texts()).toContain("트로피");
  expect(blocks()).toEqual([[104, 26], [88, 12 * 1.3], [72, 12 * 1.3], [80, 12 * 1.3], [104, 26], [232, 12 * 1.3]]);
});

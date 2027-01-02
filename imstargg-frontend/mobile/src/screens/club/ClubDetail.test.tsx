import clubs from "@fixtures/clubs.json";
import tags from "@fixtures/tags.json";
import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { Activity, useEffect, useState } from "react";
import { AccessibilityInfo, Dimensions, StyleSheet } from "react-native";
import { clubMemberRoleLabel } from "@/domains/club/labels";
import { sortMembers } from "@/domains/club/members";
import { toClub, type Club } from "@/domains/club/model";
import type { ClubResponse } from "@/domains/club/dto";
import * as format from "@/lib/format";
import { colors } from "~/ds/tokens";
import type { RenewalView } from "~/features/renewal/useRenewalView";
import { layOutList, renderScreen } from "../../../tests/setup/render";
import { ClubDetail } from "./ClubDetail";

jest.mock("expo-router", () => {
  const router = { navigate: () => undefined, canDismiss: () => false };
  return { ...jest.requireActual("expo-router"), useRouter: () => router };
});

/** 멤버 25명, 필요 트로피 0. */
const CLUB = toClub(clubs.content.find(({ tag }) => tag === tags.clubOk) as ClubResponse);
const EMPTY: Club = { ...CLUB, members: [] };
const [BY_TROPHIES, BY_ROLE] = (["trophies", "role"] as const).map((key) => sortMembers(CLUB.members, { key, order: "descending" }).map(({ name }) => name)) as [string[], string[]];
const [MORE, INTRO] = ["더 보기", "클럽 소개"];

const WAITING: RenewalView = { state: "waiting", checked: false, renewedAt: null, renew: () => undefined };
const NONE: RenewalView = { ...WAITING, state: "none" };
const onPressMember = jest.fn();
const onRefresh = async () => undefined;

type Shown = { club?: Club; renewal?: RenewalView; covered?: boolean };
let change: (next: Shown) => Promise<void>;
/** 받은 클럽과 갱신의 상태, 다른 화면에 덮였는지를 바꿀 수 있는 화면. */
function Detail({ first }: { first: Shown }) {
  const [{ club, renewal = club ? NONE : WAITING, covered = false }, set] = useState(first);
  useEffect(() => void (change = (next) => act(async () => set((now) => ({ ...now, ...next })))), []);
  return (
    <Activity mode={covered ? "hidden" : "visible"}>
      <ClubDetail tag={CLUB.tag} club={club} renewal={renewal} onRefresh={onRefresh} onPressMember={onPressMember} />
    </Activity>
  );
}

/** 시계를 100ms 씩 보낸다. 긴 목록은 그릴 때마다 다음 열 줄을 잡는다. */
async function pass(ms: number) {
  for (let left = ms; left > 0; left -= 100) await act(async () => void (await jest.advanceTimersByTimeAsync(Math.min(100, left))));
}
/** 첫 그림에 열 줄이 드는 낮은 화면으로 바꾼다. */
const lower = () => Dimensions.set({ window: { ...Dimensions.get("window"), height: 480 } });
/** 열고 줄이 모두 그려질 때까지 기다린다. */
async function open(club?: Club) {
  await renderScreen(<Detail first={{ club }} />);
  await layOutList();
  await pass(300);
}

const button = (name: string | RegExp) => screen.queryByRole("button", { name });
const press = async (role: "button" | "radio" | "link", name: string | RegExp) => {
  await fireEvent.press(screen.getByRole(role, { name }));
  await pass(300);
};
const rows = () => screen.queryAllByRole("link", { name: /, 트로피 [\d,]+$/ });
const names = () => rows().map(({ props }) => (props.accessibilityLabel as string).split(", ")[0]);
/** 표의 머리. 붙은 사본은 빼고 센다. */
const heads = () => ["역할", "트로피"].map((title) => button(new RegExp(`^${title} 정렬`))?.props.accessibilityLabel);
/** 분포에서 줄과 점선이 놓인 차례. */
const distribution = () =>
  screen.container
    .queryAll(({ type, props }) => (type === "View" && /, \d+명$/.test(props["aria-label"])) || (type === "Text" && /^필요 트로피 \d/.test(props.children)))
    .map(({ props }): string => props["aria-label"] ?? props.children);
/** 읽기 초점이 간 줄의 이름. */
const focused = () =>
  jest.mocked(AccessibilityInfo.sendAccessibilityEvent).mock.calls.map(([target, event]) => {
    const { props } = target as unknown as { props: { accessibilityLabel: string } };
    return `${event} ${props.accessibilityLabel.split(",")[0]}`;
  });
/** 이것이 놓인 면. 바탕을 칠한 가장 가까운 부모다. */
function faceOf(node: ReturnType<typeof rows>[number]) {
  let face = node;
  while (!StyleSheet.flatten(face.props.style)?.backgroundColor) face = face.parent!;
  return StyleSheet.flatten(face.props.style);
}
/** 이름 자리의 덩어리 여덟의 폭. */
const waitingNames = () =>
  screen.container.queryAll(({ type, props }) => type === "View" && props["aria-hidden"] === true && StyleSheet.flatten(props.style)?.height === 14).map(({ props }) => StyleSheet.flatten(props.style).width);
const busy = () => screen.container.queryAll(({ props }) => props["aria-busy"] === true).length;

beforeEach(() => jest.useFakeTimers());
afterEach(() => void jest.useRealTimers());

describe("받기 전", () => {
  test("받기 전에는 태그만 있고 복사 · 명수 · 더 보기가 없다", async () => {
    await open();
    expect(screen.getByText(CLUB.tag)).toBeOnTheScreen();
    for (const label of ["총 트로피", "평균 트로피", "필요 트로피"]) expect(screen.getByText(label)).toBeOnTheScreen();
    expect(screen.getAllByRole("heading").map(({ props }) => props.children)).toEqual(["멤버"]);
    expect(heads()).toEqual(["역할 정렬", "트로피 정렬, 내림차순"]);
    expect(waitingNames()).toEqual([72, 90, 56, 84, 64, 92, 60, 88]);
    expect(busy()).toBe(2);
    expect([button(/복사$/), screen.queryByText(/^\d+명$/), button(MORE), button(INTRO)]).toEqual([null, null, null, null]);

    await change({ club: CLUB });
    await pass(300);
    expect(screen.getByRole("heading", { name: CLUB.name })).toBeOnTheScreen();
    expect(screen.getByText("25명")).toBeOnTheScreen();
    expect([busy(), waitingNames()]).toEqual([0, []]);
    for (const name of [/복사$/, MORE, INTRO]) expect(button(name)).toBeOnTheScreen();
    expect(names()).toEqual(BY_TROPHIES.slice(0, 15));
  });

  test("기다리는 동안 고른 분포가 값이 와도 그대로다", async () => {
    await open();
    await press("radio", "트로피 분포");
    expect(screen.getByRole("heading", { name: "트로피 분포" })).toBeOnTheScreen();
    expect([waitingNames(), heads(), distribution(), busy()]).toEqual([[], [undefined, undefined], [], 2]);
    await change({ club: CLUB });
    await pass(300);
    expect(screen.getByRole("radio", { name: "트로피 분포" })).toBeChecked();
    expect(distribution()).toEqual(["6–8만, 2명", "4–6만, 11명", "2–4만, 12명"]);
    expect([names(), button(MORE), busy()]).toEqual([[], null, 0]);
  });

  test("기다리는 동안 고른 정렬이 값이 와도 그대로다", async () => {
    await open();
    await press("button", "역할 정렬");
    await change({ club: CLUB });
    await pass(300);
    expect(heads()).toEqual(["역할 정렬, 내림차순", "트로피 정렬"]);
    expect(names()).toEqual(BY_ROLE.slice(0, 15));
  });
});

describe("머리", () => {
  test("유형의 칩과 기록 넷이 있다", async () => {
    await open({ ...CLUB, type: "INVITE_ONLY", requiredTrophies: 30_000 });
    expect(screen.getByText("가입 신청 필요")).toBeOnTheScreen();
    for (const label of ["총 트로피, 1,038,023", "멤버, 25/30", "평균 트로피, 41,521", "필요 트로피, 30,000"]) expect(screen.getByLabelText(label)).toBeOnTheScreen();
    expect(screen.getByText("빈자리 5")).toBeOnTheScreen();
    expect(button("갱신")).toBeOnTheScreen();
  });

  test("모르는 유형이면 칩이 없다", async () => {
    await open({ ...CLUB, type: "UNKNOWN" });
    expect(screen.getByRole("heading", { name: CLUB.name })).toBeOnTheScreen();
    expect(screen.queryByText(/^(가입 가능|가입 신청 필요|비공개)$/)).toBeNull();
  });
});

describe("멤버", () => {
  test("0명이면 평균 · 표 머리 · 더 보기가 없다", async () => {
    await open(EMPTY);
    for (const label of ["멤버, 0/30", "필요 트로피, 0"]) expect(screen.getByLabelText(label)).toBeOnTheScreen();
    for (const text of ["빈자리 30", "0명", "클럽 멤버가 없어요"]) expect(screen.getByText(text)).toBeOnTheScreen();
    expect([screen.queryByText("평균 트로피"), button(MORE), heads()]).toEqual([null, null, [undefined, undefined]]);
    expect(faceOf(screen.getByText("클럽 멤버가 없어요"))).toMatchObject({ backgroundColor: colors.surface, borderRadius: 16 });
    // 자를 기준이 없어 모든 구간을 둔다
    await press("radio", "트로피 분포");
    expect(distribution()).toHaveLength(11);
    expect(distribution().every((row) => row.endsWith(", 0명"))).toBe(true);
  });

  test("줄은 한 문장으로 읽히고 그림은 따로 읽히지 않는다. 모르는 역할은 '–' 다", async () => {
    const [first, second] = sortMembers(CLUB.members, { key: "trophies", order: "descending" });
    await open({ ...CLUB, members: [first!, { ...second!, role: "UNKNOWN" }] });
    const role = clubMemberRoleLabel(first!.role);
    const trophies = [first!, second!].map((one) => format.formatNumber(one.trophies));
    expect(rows().map(({ props }) => props.accessibilityLabel)).toEqual([`${first!.name}, ${role}, 트로피 ${trophies[0]}`, `${second!.name}, 트로피 ${trophies[1]}`]);
    expect(screen.queryAllByRole("img", { includeHiddenElements: true })).toEqual([]);
    expect(screen.getByLabelText("기록 없음", { includeHiddenElements: true })).toHaveTextContent("–");
    expect(screen.getByText(second!.tag, { includeHiddenElements: true })).toBeOnTheScreen();
  });

  test("역할 정렬은 회장부터이고 다시 누르면 뒤집힌다", async () => {
    await open(CLUB);
    expect(heads()).toEqual(["역할 정렬", "트로피 정렬, 내림차순"]);
    await press("button", "역할 정렬");
    expect(rows()[0]!.props.accessibilityLabel).toBe("방랑하는고래, 회장, 트로피 57,493");
    expect(names()).toEqual(BY_ROLE.slice(0, 15));
    await press("button", "역할 정렬, 내림차순");
    expect(heads()).toEqual(["역할 정렬, 오름차순", "트로피 정렬"]);
    expect(names()).toEqual(BY_ROLE.toReversed().slice(0, 15));
  });

  test("더 보기가 있으면 그 줄이, 다 펴면 끝줄이 아래 모서리를 둥글린다", async () => {
    await open(CLUB);
    const cornerOf = (node: ReturnType<typeof rows>[number]) => faceOf(node).borderBottomLeftRadius;
    expect([cornerOf(rows().at(-1)!), cornerOf(button(MORE)!.parent!)]).toEqual([undefined, 16]);
    await press("button", MORE);
    expect(rows().map(cornerOf)).toEqual([...Array.from({ length: 24 }, () => undefined), 16]);
  });

  test("열다섯이면 더 보기가 없다", async () => {
    await open({ ...CLUB, members: CLUB.members.slice(0, 15) });
    expect(rows()).toHaveLength(15);
    expect(button(MORE)).toBeNull();
  });

  test("더 보기를 누르면 버튼이 사라지고 읽기 초점이 16번째 줄로 한 번만 간다", async () => {
    await open(CLUB);
    expect(focused()).toEqual([]);
    await press("button", MORE);
    expect(button(MORE)).toBeNull();
    expect(names()).toEqual(BY_TROPHIES);
    expect(focused()).toEqual([`focus ${BY_TROPHIES[15]}`]);
    // 정렬이나 보기를 바꾸면 열여섯째 줄이 다시 붙는다
    for (const [role, name] of [["button", "역할 정렬"], ["button", "트로피 정렬"], ["radio", "트로피 분포"], ["radio", "멤버"]] as const) await press(role, name);
    await change({ covered: true });
    await change({ covered: false });
    await pass(300);
    expect(names()).toEqual(BY_TROPHIES);
    expect(focused()).toHaveLength(1);
  });

  test("새 줄이 놓이기 전에 화면을 떠나면 돌아와도 읽기 초점을 옮기지 않는다", async () => {
    // 목록이 제 크기를 알기 전에는 처음 열 줄뿐이다
    lower();
    await renderScreen(<Detail first={{ club: CLUB }} />);
    await press("button", MORE);
    expect(names()).toHaveLength(10);
    await change({ covered: true });
    await change({ covered: false });
    await layOutList();
    await pass(300);
    expect(names()).toEqual(BY_TROPHIES);
    expect(focused()).toEqual([]);
  });

  // 자리를 모르면 세게 밀 때 중간에 멈춘다
  test("아직 그리지 않은 줄의 자리가 줄의 높이만큼 잡혀 있다", async () => {
    lower();
    await renderScreen(<Detail first={{ club: CLUB }} />);
    expect(rows()).toHaveLength(10);
    const heights = screen.container.queryAll(({ props }) => props.style).map(({ props }) => StyleSheet.flatten(props.style).height);
    expect(heights).toContain(5 * 48);
  });

  test("줄을 누르면 그 태그로 부른다", async () => {
    await open(CLUB);
    await press("link", new RegExp(`^${CLUB.members[0]!.name}, `));
    expect(onPressMember.mock.calls).toEqual([[CLUB.members[0]!.tag]]);
  });

  test("갱신의 상태가 바뀌거나 더 펴도 이미 있는 줄은 다시 그리지 않는다", async () => {
    await open(CLUB);
    const drawn = jest.spyOn(format, "formatNumber");
    /** 새로 그린 줄. 한 줄이 읽는 문장과 칸에서 트로피를 두 번 적는다. */
    const drawnRows = () => drawn.mock.calls.filter(([trophies]) => CLUB.members.some((one) => one.trophies === trophies)).length / 2;
    await change({ renewal: { ...NONE, state: "running" } });
    await pass(300);
    expect(button("갱신 중…")).toBeOnTheScreen();
    expect(drawnRows()).toBe(0);
    await press("button", MORE);
    expect(drawnRows()).toBe(10);
  });
});

describe("보기", () => {
  test("보기를 오가도 정렬 · 편 것 · 펼친 소개가 남는다", async () => {
    await open(CLUB);
    await press("button", "역할 정렬");
    await press("button", MORE);
    await press("button", INTRO);
    await press("radio", "트로피 분포");
    expect([names(), heads()]).toEqual([[], [undefined, undefined]]);
    expect(screen.queryByRole("heading", { name: "멤버" })).toBeNull();
    expect(button(INTRO)).toBeExpanded();
    await press("radio", "멤버");
    expect(names()).toEqual(BY_ROLE);
    expect(button(MORE)).toBeNull();
    expect(button(INTRO)).toBeExpanded();
    expect(screen.getByText(CLUB.description)).toBeOnTheScreen();
  });

  // 내용이 짧은 보기로 바꾸면 스크롤이 위로 당겨져, 누른 칸이 손가락 아래에서 달아난다
  test("내용이 짧아도 보기 전환이 상태 줄 띠에 가릴 때까지 내려간 자리가 남는다", async () => {
    await open(CLUB);
    let views = screen.getByRole("radio", { name: "멤버" });
    while (!views.props.onLayout) views = views.parent!;
    expect(views).toHaveProp("collapsable", false);
    await fireEvent(views, "layout", { nativeEvent: { layout: { x: 0, y: 242, width: 412, height: 76 } } });
    // 헤더의 자리 48 과 보이는 높이 875 까지다
    expect(StyleSheet.flatten(screen.getByTestId("scroll").props.contentContainerStyle).minHeight).toBe(48 + 242 + 76 + 875);
  });

  test("점선은 맨 위 · 사이 · 맨 아래에 서고 필요 트로피가 0 이면 없다", async () => {
    await open({ ...CLUB, requiredTrophies: 80_000 });
    await press("radio", "트로피 분포");
    const buckets = ["6–8만, 2명", "4–6만, 11명", "2–4만, 12명"];
    expect(distribution()).toEqual(["필요 트로피 80,000", ...buckets]);
    for (const [requiredTrophies, at] of [[40_000, 2], [1_000, 3]] as const) {
      await change({ club: { ...CLUB, requiredTrophies } });
      expect(distribution()).toEqual(buckets.toSpliced(at, 0, `필요 트로피 ${format.formatNumber(requiredTrophies)}`));
    }
    await change({ club: CLUB });
    expect(distribution()).toEqual(buckets);
  });

  // 한 변에만 테두리를 주면 iOS 가 위아래를 겹쳐 그린다
  test("필요 트로피의 점선은 네 변을 두르고 윗변만 보인다", async () => {
    await open({ ...CLUB, requiredTrophies: 40_000 });
    await press("radio", "트로피 분포");
    const dashed = screen.container.queryAll(({ props }) => StyleSheet.flatten(props.style)?.borderStyle === "dashed");
    expect(dashed).toHaveLength(2);
    for (const line of dashed) {
      expect(line).toHaveStyle({ height: 2, borderWidth: 1 });
      expect(line.parent).toHaveStyle({ height: 1, overflow: "hidden" });
    }
  });

  test("분포의 줄은 저마다 한 묶음이고 막대는 가장 많은 구간에 견준 폭이다", async () => {
    await open(CLUB);
    await press("radio", "트로피 분포");
    const widths = distribution().map((label) => {
      const row = screen.getByLabelText(label);
      expect(row).toHaveProp("accessible", true);
      return row.queryAll(({ props }) => /%$/.test(StyleSheet.flatten(props.style)?.width)).map(({ props }) => parseFloat(StyleSheet.flatten(props.style).width))[0];
    });
    [2, 11, 12].forEach((count, i) => expect(widths[i]).toBeCloseTo((count / 12) * 100));
    expect(within(screen.getByLabelText("4–6만, 11명")).getByText("11명")).toBeOnTheScreen();
    // 넓은 화면에서도 480 에서 멈춘다
    expect(screen.getByLabelText("4–6만, 11명").parent).toHaveStyle({ maxWidth: 480 });
  });
});

describe("소개", () => {
  test("처음에는 접혀 있고 줄바꿈은 한 칸이다", async () => {
    await open({ ...CLUB, description: "매일 저녁\n9시" });
    expect(button(INTRO)).toBeCollapsed();
    expect(screen.queryByText("매일 저녁 9시")).toBeNull();
    await press("button", INTRO);
    expect(screen.getByText("매일 저녁 9시")).toBeOnTheScreen();
  });

  test("소개가 빈칸뿐이면 카드가 없다", async () => {
    await open({ ...CLUB, description: " \n " });
    expect(names()).toHaveLength(15);
    expect(button(INTRO)).toBeNull();
  });
});

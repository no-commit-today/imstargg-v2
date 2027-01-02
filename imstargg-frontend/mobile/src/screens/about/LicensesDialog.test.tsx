import { fireEvent, screen, within } from "@testing-library/react-native";
import { renderScreen } from "../../../tests/setup/render";
import { LicensesButton } from "./LicensesDialog";
import licenses from "./licenses.json";

const libraries = licenses.flatMap(({ license, libraries: all }) => all.flatMap(({ names, notice }) => names.map((name) => ({ license, name, notice }))));
/** 이름이 같은 것을 모두 준다. 라이선스가 둘인 것은 둘이다. */
const licensesOf = (name: string) => libraries.filter((one) => one.name === name).map(({ license }) => license);
const noticeOf = (name: string) => libraries.find((one) => one.name === name)?.notice;

describe("목록", () => {
  test("라이선스마다 글이 하나씩 있고 이름과 저작권 줄이 빠지지 않는다", () => {
    expect(libraries.length).toBeGreaterThan(100);
    for (const { license, text } of licenses) expect([license, text.length > 200]).toEqual([license, true]);
    // 같은 글을 두 번 싣지 않는다
    expect(new Set(licenses.map(({ text }) => text)).size).toBe(licenses.length);
    for (const { name, notice } of libraries) expect([name, notice.trim() !== ""]).toEqual([name, true]);
    for (const { license, name, notice } of libraries) {
      // 공개 접미사 목록의 고지는 저작권 줄 없이 원본의 주소를 적는다
      if (license !== "MPL-2.0") expect([name, notice]).toEqual([name, expect.stringMatching(/copyright/i)]);
    }
    expect(licenses.find(({ license }) => license === "MIT")!.text).toMatch(/^Permission is hereby granted, free of charge/);
  });

  test("Pretendard · lucide · Feather · 랭크 그림이 들어 있다", () => {
    expect(licensesOf("Pretendard")).toEqual(["OFL-1.1"]);
    expect(licensesOf("lucide")).toEqual(["ISC"]);
    expect(licensesOf("Feather")).toEqual(["MIT"]);
    expect(licensesOf("경쟁전 랭크 그림")).toEqual(["MIT"]);
    expect(noticeOf("Pretendard")).toContain("Reserved Font Name Pretendard");
    expect(noticeOf("경쟁전 랭크 그림")).toBe("Copyright (c) 2024 Brawlify");
  });

  test("번들과 네이티브의 것이 함께 들어 있다", () => {
    for (const name of ["react-native", "expo-router", "React Navigation", "Hermes"]) expect([name, licensesOf(name)]).toEqual([name, ["MIT"]]);
    for (const name of ["AndroidX", "Kotlin", "OkHttp", "Folly"]) expect([name, licensesOf(name)]).toEqual([name, ["Apache-2.0"]]);
    expect(licensesOf("libjpeg-turbo")).toEqual(["BSD-3-Clause", "IJG"]);
  });

  test("KoBrawl Gothic 은 오픈소스로 적지 않는다", () => {
    expect(JSON.stringify(licenses)).not.toMatch(/kobrawl|joonfont/i);
  });

  test("우리 꾸러미와 로컬 경로가 끼지 않는다", () => {
    expect(JSON.stringify(licenses)).not.toMatch(/imstar|no-?commit-?today|node_modules|\/(Users|home|private|var)\/|[A-Z]:\\\\|\.pnpm/i);
  });
});

describe("창", () => {
  const open = async () => {
    await renderScreen(<LicensesButton />);
    await fireEvent.press(screen.getByRole("button", { name: "오픈소스 라이선스" }));
    return within(screen.getByTestId("dialog"));
  };

  test("창의 이름이 닫기 단추와 함께 읽힌다", async () => {
    const dialog = await open();
    expect(dialog.getAllByRole("heading")[0]).toHaveTextContent("오픈소스 라이선스");
    await fireEvent.press(dialog.getByRole("button", { name: "닫기" }));
    expect(screen.queryByTestId("dialog")).toBeNull();
  });

  test("라이선스마다 이름 · 저작권 줄 · 글을 보인다", async () => {
    const dialog = await open();
    expect(dialog.getAllByRole("heading").slice(1).map(({ props }) => props.children)).toEqual(licenses.map(({ license }) => license));
    for (const { libraries: all, text } of licenses) {
      expect(dialog.getByText(text)).toBeOnTheScreen();
      for (const { names, notice } of all) {
        expect(dialog.getAllByText(names.join(", ")).length).toBeGreaterThan(0);
        expect(dialog.getAllByText(notice).length).toBeGreaterThan(0);
      }
    }
  });
});

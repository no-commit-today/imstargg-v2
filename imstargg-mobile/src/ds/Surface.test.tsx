import { renderHook } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { Surface, useColors, type SurfaceName } from "./Surface";
import { colors, surfaceColors } from "./tokens";

/** 바깥 면부터 차례로 감싼 자리에서 받는 색. */
async function colorsIn(...surfaces: SurfaceName[]) {
  const wrapper = ({ children }: { children: ReactNode }) =>
    surfaces.reduceRight((inner, name) => <Surface name={name}>{inner}</Surface>, children);
  return (await renderHook(useColors, { wrapper })).result.current;
}

test("card 안의 control-bg 는 fill, 밖은 surface", async () => {
  expect((await colorsIn("card"))["control-bg"]).toBe(colors.fill);
  expect((await colorsIn())["control-bg"]).toBe(colors.surface);
});

test("profile 안의 ink 는 어두운 테마의 값이고, 면이 바꾸지 않는 색은 그대로다", async () => {
  const palette = await colorsIn("profile");
  expect(palette.ink).toBe(surfaceColors.profile.ink);
  expect(palette.ink).not.toBe(colors.ink);
  expect(palette["victory-row"]).toBe(colors["victory-row"]);
});

test("float 의 control-bg 와 header 의 ink 는 그 면에 적힌 값이다", async () => {
  expect((await colorsIn("float"))["control-bg"]).toBe(surfaceColors.float["control-bg"]);
  expect((await colorsIn("header")).ink).toBe(surfaceColors.header.ink);
});

test("밝은 면으로 다시 감싸면 밝은 값", async () => {
  expect((await colorsIn("profile", "card")).ink).toBe(colors.ink);
});

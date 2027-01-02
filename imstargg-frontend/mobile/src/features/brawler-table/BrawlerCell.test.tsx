import brawlers from "@fixtures/brawlers.json";
import { screen } from "@testing-library/react-native";
import { StyleSheet } from "react-native";
import type { BrawlerResponse, BrawlerRole } from "@/domains/brawler/dto";
import { roleIconUrl } from "@/domains/brawler/labels";
import { toBrawler } from "@/domains/brawler/model";
import { renderScreen } from "../../../tests/setup/render";
import { BrawlerCell } from "./BrawlerCell";

const COLT = toBrawler(brawlers.content.find(({ id }) => id === 16000001) as BrawlerResponse);

const show = (role: BrawlerRole) => renderScreen(<BrawlerCell brawler={{ ...COLT, role }} />);
const pictures = () => screen.container.queryAll(({ type }) => type.includes("ExpoImage"));

test("이름이 보이는 글이고 초상과 역할 그림은 읽히지 않는다", async () => {
  await show("DAMAGE_DEALER");
  expect(screen.getByText("콜트")).toBeOnTheScreen();
  expect(pictures().map(({ props }) => props.recyclingKey)).toEqual([COLT.portraitImageUrl, roleIconUrl("DAMAGE_DEALER")]);
  expect(screen.queryAllByRole("img")).toEqual([]);
});

test.each([
  ["TANK", 16],
  ["DAMAGE_DEALER", 17],
  ["ARTILLERY", 17],
] as const)("역할 그림은 높이 16 에 그림의 폭을 따른다: %s", async (role, width) => {
  await show(role);
  const icon = pictures().find(({ props }) => props.recyclingKey === roleIconUrl(role))!;
  expect(StyleSheet.flatten(icon.props.style)).toMatchObject({ width, height: 16 });
});

test("모르는 역할은 그리지 않는다", async () => {
  await show("NEW_ROLE" as BrawlerRole);
  expect(pictures().map(({ props }) => props.recyclingKey)).toEqual([COLT.portraitImageUrl]);
});

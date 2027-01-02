import { screen } from "@testing-library/react-native";
import { renderScreen } from "../../tests/setup/render";
import { PageHead } from "./PageHead";

test("제목은 머리글이고 설명은 그 아래의 글이다", async () => {
  await renderScreen(<PageHead title="트로피 랭킹" description="트로피가 가장 많은 클럽 200곳이에요" />);
  expect(screen.getByRole("heading", { name: "트로피 랭킹" })).toBeOnTheScreen();
  expect(screen.getAllByText(/./).map(({ children }) => children.join(""))).toEqual(["트로피 랭킹", "트로피가 가장 많은 클럽 200곳이에요"]);
});

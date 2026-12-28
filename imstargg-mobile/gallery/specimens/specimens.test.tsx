import { PLACES } from "../../tests/parts/boards";
import { renderScreen } from "../../tests/setup/render";
import { SPECIMENS } from ".";
import { SCREENS } from "./screens";

const specimens = [
  ...Object.entries(SPECIMENS).flatMap(([part, states]) => Object.entries(states).map(([state, node]) => [`${part}/${state}`, node] as const)),
  ...Object.entries(SCREENS).map(([name, node]) => [`screen/${name}`, node] as const),
];

test.each(specimens)("%s 를 그린다", async (_id, node) => {
  const { toJSON } = await renderScreen(<>{node}</>);
  expect(toJSON()).not.toBeNull();
});

test("견본마다 견줄 시안의 자리나 없는 까닭이 적혀 있다", () => {
  expect(Object.keys(PLACES).sort()).toEqual(specimens.map(([id]) => id).sort());
});

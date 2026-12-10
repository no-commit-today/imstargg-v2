// 위반 예시: brawler 가 player 를 부른다(허용 방향은 player → brawler).
import { fetchPlayer } from "../player/api";

export const reverse = fetchPlayer;

import type { Club, ClubMember } from "@/domains/club/model";
import { clubRecords, descriptionOf, distributionOf, memberLabel, type DistributionRow } from "./clubView";

const MEMBER: ClubMember = { tag: "#9QV2L8PYR", name: "별빛토끼", nameColor: null, role: "VICE_PRESIDENT", trophies: 52_410, iconId: 1, iconImageUrl: null };
const membersWith = (...trophies: number[]) => trophies.map((one, i) => ({ ...MEMBER, tag: `#${i}`, trophies: one }));
const CLUB: Club = {
  tag: "#2YQ8L0CC",
  name: "브롤 연구소",
  description: "",
  type: "INVITE_ONLY",
  badgeId: 1,
  badgeImageUrl: null,
  requiredTrophies: 30_000,
  trophies: 1_024_330,
  members: [],
};

test("평균은 반올림하고 0명이면 null 이다", () => {
  expect(clubRecords({ ...CLUB, members: membersWith(20_000, 20_001) })).toEqual({
    trophies: "1,024,330",
    members: "2/30",
    vacancies: "빈자리 28",
    average: "20,001",
    required: "30,000",
  });
  expect(clubRecords({ ...CLUB, members: membersWith(20_000, 20_000, 20_001) }).average).toBe("20,000");
  expect(clubRecords(CLUB)).toMatchObject({ members: "0/30", vacancies: "빈자리 30", average: null });
});

test("모르는 역할은 읽는 문장에서 빠진다", () => {
  expect(memberLabel(MEMBER)).toBe("별빛토끼, 부회장, 트로피 52,410");
  expect(memberLabel({ ...MEMBER, role: "UNKNOWN" })).toBe("별빛토끼, 트로피 52,410");
});

test("가장 많은 구간이 1 이고 모두 0명이면 0 이다", () => {
  // 6–8만은 사이의 0명이라 남는다
  const { rows, requiredAt } = distributionOf({ members: membersWith(90_000, 50_000, 45_000, 41_000, 40_000, 30_000), requiredTrophies: 40_000 });
  expect(rows).toEqual([
    { label: "8–10만", count: 1, share: 0.25 },
    { label: "6–8만", count: 0, share: 0 },
    { label: "4–6만", count: 4, share: 1 },
    { label: "2–4만", count: 1, share: 0.25 },
  ] satisfies DistributionRow[]);
  expect(requiredAt).toBe(3);

  const none = distributionOf({ members: [], requiredTrophies: 0 });
  expect(none.rows).toHaveLength(11);
  expect(none.rows.every(({ count, share }) => count === 0 && share === 0)).toBe(true);
  expect(none.requiredAt).toBeNull();
});

test("소개의 줄바꿈은 한 칸이고 빈칸뿐이면 null 이다", () => {
  expect(descriptionOf({ ...CLUB, description: "  매일 저녁 9시\n\n함께   해요\r\n환영 " })).toBe("매일 저녁 9시 함께 해요 환영");
  for (const description of ["", " \n\t "]) expect(descriptionOf({ ...CLUB, description })).toBeNull();
});

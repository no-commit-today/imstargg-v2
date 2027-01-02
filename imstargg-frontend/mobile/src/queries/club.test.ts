import type { QueryClient } from "@tanstack/react-query";
import tags from "@fixtures/tags.json";
import { ServerError } from "@/lib/http/errors";
import { toUrlPath } from "@/lib/tag";
import { createQueryClient } from "~/platform/queryClient";
import { mockApi } from "../../tests/setup/api";
import { clubReplies } from "../../tests/setup/replies";
import { clubProfile } from "./club";

const CLUB = `/v1/clubs/${toUrlPath(tags.clubOk)}`;

let client: QueryClient;
beforeEach(() => void (client = createQueryClient()));
afterEach(() => client.clear());

test("저장된 적 없는 클럽은 null 이다", async () => {
  mockApi({ ...clubReplies(), [`/v1/clubs/${toUrlPath(tags.clubNew)}`]: () => new Response(null, { status: 404 }) });
  await expect(client.fetchQuery(clubProfile(tags.clubNew))).resolves.toBeNull();
  await expect(client.fetchQuery(clubProfile(tags.clubOk))).resolves.toMatchObject({ tag: tags.clubOk });
});

test("503 은 오류다", async () => {
  mockApi({ [CLUB]: () => new Response(null, { status: 503 }) });
  await expect(client.fetchQuery({ ...clubProfile(tags.clubOk), retry: false })).rejects.toBeInstanceOf(ServerError);
});

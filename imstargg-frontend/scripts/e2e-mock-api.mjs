// 픽스처 API: tests/fixtures/api 의 합성 JSON 을 백엔드 모양 그대로 낸다. Node 내장 http 만 쓴다.
//   node scripts/e2e-mock-api.mjs [--port 4010]
//   GET /__control/health · POST /__control/reset[?type=player|club](갱신 상태 초기화)
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "../tests/fixtures/api");

function parsePort() {
  const i = process.argv.indexOf("--port");
  return i >= 0 ? Number(process.argv[i + 1]) : 4010;
}

const cache = new Map();
function load(rel) {
  if (!cache.has(rel)) {
    const file = path.join(ROOT, rel);
    cache.set(rel, fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null);
  }
  return cache.get(rel);
}

/**
 * 1인 통계에 밴률을 붙인 복사본. 운영 API 처럼 경쟁전 구간이면 값(픽스처는 지어내지 않고 그 항목의 pickRate 를 쓴다), 트로피 구간이면 null.
 * load 가 파일을 캐시하므로 원본을 고치지 않는다(고치면 다음 요청이 오염된다).
 */
function withBanRate(body, tierRange) {
  const ranked = (tierRange ?? "").startsWith("RANKED_");
  return { ...body, items: body.items.map((item) => ({ ...item, banRate: ranked ? item.pickRate : null })) };
}

/** 앞 패치에서의 승률 차이(앞에서부터 여덟 브롤러). 두 패치가 같은 파일이라 그대로면 브롤러 목록의 옆 칸(오르내린 브롤러)이 비어 있다. */
const PREVIOUS_PATCH_WIN_RATE = [-0.028, 0.031, -0.023, 0.025, -0.017, 0.018, -0.012, 0.011];

/** 앞 패치의 1인 통계: 앞 여덟 브롤러의 승률만 옮긴 복사본. 최신 패치면 그대로 낸다. */
function asPatch(body, patchDate) {
  if (patchDate !== load("statistics/patches.json").content[1].patchDate) return body;
  const items = body.items.map((item, i) => ({ ...item, winRate: item.winRate + (PREVIOUS_PATCH_WIN_RATE[i] ?? 0) }));
  return { ...body, items };
}

const tags = load("tags.json");
const players = load("players.json").content;
const clubs = load("clubs.json").content;
const brawlers = load("brawlers.json").content;
const rotation = load("events/rotation.json").content;
const ranked = load("events/ranked.json").content;
const events = new Map([...rotation.map((r) => r.event), ...ranked].map((e) => [e.id, e]));

// 로테이션 시각은 픽스처를 받은 때(시안 기준 시각 2026-12-05T23:12Z, 결정 기록 `design-mockups/project/docs/DECISIONS.md` 15장)를 이 서버가 뜬 때로 옮겨 낸다.
// 그대로 내면 모든 이벤트가 이미 끝나 남은 시간 칩이 없다. 옮기는 양은 뜰 때 한 번 정해 같은 실행 안에서는 시각이 고정이다.
const ROTATION_REFERENCE = Date.parse("2026-12-05T23:12:00Z");
const rotationShift = Date.now() - ROTATION_REFERENCE;
const shiftIso = (iso) => new Date(Date.parse(iso) + rotationShift).toISOString();
const liveRotation = {
  content: rotation.map((r) => ({ ...r, startTime: shiftIso(r.startTime), endTime: shiftIso(r.endTime) })),
};

const normTag = (raw) => {
  const t = decodeURIComponent(raw).trim().toUpperCase();
  return t.startsWith("#") ? t : `#${t}`;
};
const DEFAULT_BRAWLER = 16000001;
const SEED_PLAYER = tags.playerOk;
const SEED_PLAYER_NAME = players.find((p) => p.tag === SEED_PLAYER).name;

// ---- 갱신 상태(메모리) ----
// key: `${type}:${tag}` → { requestedAt }. POST 응답이 진행 중이고, 다음 GET 부터 최종 상태(COMPLETED · NOT_FOUND · FAILED)다.
let renewals = new Map();
const ALWAYS_COMPLETED = new Set([tags.playerOk, tags.clubOk]);

function renewalOf(type, tag, key) {
  const now = new Date().toISOString();
  const base = { tag, requestedAt: now, executedAt: null, renewedAt: null };
  if (ALWAYS_COMPLETED.has(tag)) {
    return { ...base, status: "COMPLETED", progressing: false, canRenew: true, executedAt: now, renewedAt: now };
  }
  const st = renewals.get(key);
  if (!st) return null;
  const done = (status) => ({ ...base, requestedAt: st.requestedAt, status, progressing: false, canRenew: true, executedAt: now, renewedAt: status === "COMPLETED" ? now : null });
  if (tag === tags.playerDelayed) {
    // 계속 진행 중이고 요청 10초가 지난 모양(canRenew)
    return { ...base, requestedAt: st.requestedAt, status: "EXECUTING", progressing: true, canRenew: true, executedAt: now };
  }
  if (tag === tags.playerMissing) return done("NOT_FOUND");
  if (tag === tags.playerFailed) return done("FAILED");
  const known = (type === "player" ? players : clubs).some((x) => x.tag === tag);
  return done(known ? "COMPLETED" : "NOT_FOUND");
}

function renewalCompleted(type, tag) {
  if (ALWAYS_COMPLETED.has(tag)) return true;
  return renewals.has(`${type}:${tag}`);
}

// 프로필이 있는가: 색인에 있고, 갱신해야 생기는 태그(playerNew · clubNew)는 완료된 뒤에만
function exists(type, tag) {
  const list = type === "player" ? players : clubs;
  if (!list.some((x) => x.tag === tag)) return false;
  if (tag === tags.playerNew || tag === tags.clubNew) return renewalCompleted(type, tag);
  return true;
}

// ---- 응답 도구 ----
class NotFound extends Error {}
const must = (v) => {
  if (v === null || v === undefined) throw new NotFound();
  return v;
};
const slice = (items, offset, limit) => ({
  content: items.slice(offset, offset + limit),
  hasNext: offset + limit < items.length,
});
const intOf = (v, d) => (v !== null && v !== "" && Number.isFinite(Number(v)) ? Number(v) : d);
const contains = (text, q) => String(text ?? "").toLowerCase().includes(q.toLowerCase());
const msg = (m) => Object.values(m ?? {});

function searchTags(type, q) {
  const tag = normTag(q);
  return (type === "player" ? players : clubs).filter((x) => x.tag === tag && exists(type, x.tag));
}

function searchByName(type, q, offset, limit) {
  const list = type === "player" ? players : clubs;
  const hits = q.trim().startsWith("#")
    ? searchTags(type, q.trim())
    : list.filter((x) => exists(type, x.tag) && contains(x.name, q.trim()));
  return slice(hits, offset, limit);
}

function playerBound(tag, file) {
  must(exists("player", tag) || null);
  const raw = JSON.stringify(must(load(file)));
  const name = players.find((p) => p.tag === tag).name;
  return JSON.parse(raw.replaceAll(SEED_PLAYER, tag).replaceAll(SEED_PLAYER_NAME, name));
}

function eventSearch(name) {
  const q = name.trim();
  const hits = [...events.values()].filter(
    (e) =>
      contains(e.brawlStarsMapName, q) ||
      msg(e.mapName).some((m) => contains(m, q)) ||
      msg(e.mode?.name).some((m) => contains(m, q)),
  );
  return { content: hits };
}

// 정규식 경로표
const T = "([^/]+)";
const routes = [
  ["GET", /^\/v1\/brawlers$/, () => load("brawlers.json")],
  [
    "GET",
    /^\/v1\/brawlers\/(\d+)$/,
    ([id]) => {
      const detail = load(`brawlers/${id}.json`);
      if (detail) return detail;
      const brawler = must(brawlers.find((b) => b.id === Number(id)));
      return { brawler, items: { gadgets: [], gears: [], starPowers: [], hyperCharge: null, buffies: null } };
    },
  ],
  [
    "GET",
    /^\/v1\/brawlers\/(\d+)\/info$/,
    ([id]) => {
      must(brawlers.find((b) => b.id === Number(id)));
      return load("brawler-info.json");
    },
  ],
  [
    "GET",
    /^\/v1\/brawler\/search$/,
    (_m, sp) => {
      const q = (sp.get("name") ?? "").trim();
      return { content: brawlers.filter((b) => msg(b.name).some((n) => contains(n, q))) };
    },
  ],
  ["GET", /^\/v1\/events\/rotation$/, () => liveRotation],
  ["GET", /^\/v1\/events\/ranked$/, () => load("events/ranked.json")],
  ["GET", /^\/v1\/events\/(\d+)$/, ([id]) => must(events.get(Number(id)))],
  ["GET", /^\/v1\/event\/search$/, (_m, sp) => eventSearch(sp.get("name") ?? "")],
  ["GET", /^\/v1\/seasons\/brawl-pass$/, () => load("seasons/brawl-pass.json")],
  ["GET", /^\/v1\/seasons\/ranked$/, () => load("seasons/ranked.json")],
  ["GET", /^\/v1\/statistics\/patches$/, () => load("statistics/patches.json")],
  [
    "GET",
    /^\/v1\/statistics\/brawler\/result$/,
    (_m, sp) => {
      const body = sp.get("eventId") ? load("statistics/result-event.json") : asPatch(load("statistics/result-all.json"), sp.get("patchDate"));
      return withBanRate(body, sp.get("tierRange"));
    },
  ],
  ["GET", /^\/v1\/statistics\/brawler\/rank$/, () => load("statistics/rank.json")],
  ...["pair", "trio", "enemy", "event"].map((type) => [
    "GET",
    new RegExp(`^/v1/statistics/brawler/${type}/result$`),
    (_m, sp) => load(`statistics/${type}/${sp.get("brawlerId")}.json`) ?? load(`statistics/${type}/${DEFAULT_BRAWLER}.json`),
  ]),
  [
    "GET",
    /^\/v1\/statistics\/brawler\/item\/ownership$/,
    (_m, sp) =>
      load(`statistics/item-ownership/${sp.get("brawlerId")}.json`) ?? load(`statistics/item-ownership/${DEFAULT_BRAWLER}.json`),
  ],
  [
    "GET",
    /^\/v1\/ranking\/players$/,
    (_m, sp) => ({ content: load("rankings/players.json").content.map((r) => ({ ...r, country: sp.get("country") ?? r.country })) }),
  ],
  [
    "GET",
    /^\/v1\/ranking\/clubs$/,
    (_m, sp) => ({ content: load("rankings/clubs.json").content.map((r) => ({ ...r, country: sp.get("country") ?? r.country })) }),
  ],
  [
    "GET",
    /^\/v1\/ranking\/brawlers\/(\d+)$/,
    ([id], sp) => ({
      content: load("rankings/brawlers.json").content.map((r) => ({ ...r, brawlerId: Number(id), country: sp.get("country") ?? r.country })),
    }),
  ],
  // 플레이어
  [
    "GET",
    new RegExp(`^/v1/players/${T}/renewal$`),
    ([raw]) => {
      const tag = normTag(raw);
      const key = `player:${tag}`;
      return must(renewalOf("player", tag, key));
    },
  ],
  [
    "GET",
    new RegExp(`^/v1/players/${T}/battles$`),
    ([raw], sp) => {
      const body = playerBound(normTag(raw), "player-battles.json");
      return slice(body.content, intOf(sp.get("offset"), 0), intOf(sp.get("limit"), 20));
    },
  ],
  ["GET", new RegExp(`^/v1/players/${T}/brawlers$`), ([raw]) => playerBound(normTag(raw), "player-brawlers.json")],
  [
    "GET",
    new RegExp(`^/v1/players/${T}$`),
    ([raw]) => must(players.find((p) => p.tag === normTag(raw) && exists("player", p.tag))),
  ],
  [
    "GET",
    /^\/v1\/player\/search$/,
    (_m, sp) => searchByName("player", sp.get("q") ?? "", intOf(sp.get("offset"), 0), intOf(sp.get("limit"), 20)),
  ],
  // 플레이어 통계(시즌 · 역할)
  [
    "GET",
    new RegExp(`^/v1/statistics/players/${T}/brawler/(ranked|solo-ranked)$`),
    ([raw]) => (must(exists("player", normTag(raw)) || null), load("player-statistics-brawler.json")),
  ],
  [
    "GET",
    new RegExp(`^/v1/statistics/players/${T}/brawler-role/(ranked|solo-ranked)$`),
    ([raw]) => (must(exists("player", normTag(raw)) || null), load("player-statistics-role.json")),
  ],
  [
    "GET",
    new RegExp(`^/v1/statistics/players/${T}/percentile$`),
    ([raw]) => (must(exists("player", normTag(raw)) || null), load("player-statistics-percentile.json")),
  ],
  // 클럽
  [
    "GET",
    new RegExp(`^/v1/clubs/${T}/renewal$`),
    ([raw]) => {
      const tag = normTag(raw);
      const key = `club:${tag}`;
      return must(renewalOf("club", tag, key));
    },
  ],
  ["GET", new RegExp(`^/v1/clubs/${T}$`), ([raw]) => must(clubs.find((c) => c.tag === normTag(raw) && exists("club", c.tag)))],
  [
    "GET",
    /^\/v1\/club\/search$/,
    (_m, sp) => searchByName("club", sp.get("q") ?? "", intOf(sp.get("offset"), 0), intOf(sp.get("limit"), 20)),
  ],
  // 갱신 요청 · 피드백
  ...["player", "club"].map((type) => [
    "POST",
    new RegExp(`^/v1/${type}s/${T}/renewal$`),
    ([raw]) => {
      const tag = normTag(raw);
      const key = `${type}:${tag}`;
      if (!ALWAYS_COMPLETED.has(tag)) renewals.set(key, { requestedAt: new Date().toISOString() });
      return {
        tag,
        status: "EXECUTING",
        progressing: true,
        canRenew: false,
        requestedAt: new Date().toISOString(),
        executedAt: null,
        renewedAt: null,
      };
    },
  ]),
  ["POST", /^\/v1\/feedback$/, () => ({ id: 1 })],
];

function send(res, status, body) {
  if (process.env.MOCK_API_LOG) console.log(`[mock-api] ${res.req.method} ${res.req.url} -> ${status}`);
  const payload = body === undefined ? "" : JSON.stringify(body);
  res.writeHead(status, {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "*",
    ...(payload ? { "Content-Type": "application/json; charset=utf-8" } : {}),
  });
  res.end(payload);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://127.0.0.1");
  const method = req.method ?? "GET";
  if (method === "OPTIONS") return send(res, 204);
  if (url.pathname === "/__control/health") return send(res, 200, { ok: true });
  if (url.pathname === "/__control/reset" && method === "POST") {
    // ?type=player|club 이면 그 종류만 지운다: 플레이어 · 클럽 E2E 가 다른 일꾼에서 서로의 갱신을 지우지 않게.
    const type = url.searchParams.get("type");
    renewals = type ? new Map([...renewals].filter(([key]) => !key.startsWith(`${type}:`))) : new Map();
    return send(res, 200, { ok: true });
  }
  for (const [m, re, handler] of routes) {
    if (m !== method) continue;
    const match = re.exec(url.pathname);
    if (!match) continue;
    try {
      // 본문은 쓰지 않지만 흘려 보낸다
      req.resume();
      return send(res, 200, handler(match.slice(1), url.searchParams));
    } catch (e) {
      if (e instanceof NotFound) return send(res, 404, { code: "NOT_FOUND", message: "not found" });
      console.error(e);
      return send(res, 500, { code: "INTERNAL", message: String(e) });
    }
  }
  return send(res, 404, { code: "NOT_FOUND", message: "no route" });
});

const port = parsePort();
server.listen(port, "127.0.0.1", () => console.log(`[mock-api] http://127.0.0.1:${port}`));
for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => server.close(() => process.exit(0)));

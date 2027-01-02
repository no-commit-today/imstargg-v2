// 픽스처 API 를 띄워 두고 명령을 실행한다. 사용: node scripts/with-mock-api.mjs <명령…>
// 4010 에 이미 떠 있으면(health 200) 그 서버를 쓰고 끄지 않는다.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PORT = 4010;
const BASE = `http://127.0.0.1:${PORT}`;
const [cmd, ...args] = process.argv.slice(2);
if (!cmd) {
  console.error("사용: node scripts/with-mock-api.mjs <명령…>");
  process.exit(2);
}

async function healthy() {
  try {
    return (await fetch(`${BASE}/__control/health`)).status === 200;
  } catch {
    return false;
  }
}

let server = null;
if (!(await healthy())) {
  const script = path.join(path.dirname(fileURLToPath(import.meta.url)), "../../shared/tests/mockApi.mjs");
  server = spawn(process.execPath, [script, "--port", String(PORT)], { stdio: "inherit" });
  server.on("exit", (code) => {
    if (code) {
      console.error(`[with-mock-api] 픽스처 API 가 ${code} 로 끝났다`);
      process.exit(1);
    }
  });
  let up = false;
  for (let i = 0; i < 100 && !up; i++) {
    up = await healthy();
    if (!up) await new Promise((r) => setTimeout(r, 100));
  }
  if (!up) {
    server.kill("SIGTERM");
    console.error("[with-mock-api] 픽스처 API 가 뜨지 않았다");
    process.exit(1);
  }
}

const child = spawn(cmd, args, {
  stdio: "inherit",
  env: {
    ...process.env,
    NEXT_PUBLIC_API_BASE_URL: `http://127.0.0.1:${PORT}`,
    NEXT_PUBLIC_SITE_URL: "https://imstargg.test",
  },
  shell: false,
});

for (const sig of ["SIGINT", "SIGTERM"]) process.on(sig, () => child.kill(sig));

function stopServer() {
  if (server && !server.killed) server.kill("SIGTERM");
}

child.on("error", (e) => {
  console.error(`[with-mock-api] 실행 실패: ${e.message}`);
  stopServer();
  process.exit(1);
});
child.on("exit", (code, signal) => {
  stopServer();
  process.exit(code ?? (signal ? 1 : 0));
});

// 웹의 픽스처 API 를 띄워 두고 명령을 실행한다. 사용: node scripts/with-mock-api.mjs --port <n> <명령…>
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const [flag, port, cmd, ...args] = process.argv.slice(2);
if (flag !== "--port" || !Number(port) || !cmd) {
  console.error("사용: node scripts/with-mock-api.mjs --port <n> <명령…>");
  process.exit(2);
}
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const base = `http://127.0.0.1:${port}`;
const healthy = () =>
  fetch(`${base}/__control/health`).then(
    (r) => r.status === 200,
    () => false,
  );

if (await healthy()) {
  console.error(`[with-mock-api] ${port} 에 이미 픽스처 API 가 떠 있다. 끄고 다시 실행한다`);
  process.exit(1);
}
const api = spawn(process.execPath, [path.join(root, "../imstargg-frontend/scripts/e2e-mock-api.mjs"), "--port", port], { stdio: "inherit" });
let child = null;
// 뜨는 중에 끄라는 신호가 와도 픽스처 API 를 남기지 않는다. 명령이 돌고 있으면 명령을 끄고, 그것이 끝날 때 API 를 끈다.
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    if (child) return child.kill(signal);
    api.kill("SIGTERM");
    process.exit(1);
  });
}
let up = false;
for (let i = 0; i < 100 && !up && api.exitCode === null; i++) {
  up = await healthy();
  if (!up) await new Promise((r) => setTimeout(r, 100));
}
if (!up) {
  api.kill("SIGTERM");
  console.error("[with-mock-api] 픽스처 API 가 뜨지 않았다");
  process.exit(1);
}

child = spawn(cmd, args, { cwd: root, stdio: "inherit", env: { ...process.env, EXPO_PUBLIC_API_BASE_URL: base } });
child.on("error", (e) => {
  console.error(`[with-mock-api] 실행 실패: ${e.message}`);
  api.kill("SIGTERM");
  process.exit(1);
});
child.on("exit", (code, signal) => {
  api.kill("SIGTERM");
  process.exit(code ?? (signal ? 1 : 0));
});

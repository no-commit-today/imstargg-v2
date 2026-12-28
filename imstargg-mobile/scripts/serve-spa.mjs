// 브라우저 미리보기의 정적 출력을 낸다. 화면 주소(확장자 없음)는 index.html 로 되돌린다. 사용: node scripts/serve-spa.mjs <폴더> --port <n>
import { createReadStream, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";

const [dir, flag, port] = process.argv.slice(2);
if (!dir || flag !== "--port" || !Number(port)) {
  console.error("사용: node scripts/serve-spa.mjs <폴더> --port <n>");
  process.exit(2);
}
const root = path.resolve(dir);
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".png": "image/png",
  ".webp": "image/webp",
  ".svg": "image/svg+xml",
  ".ttf": "font/ttf",
};
const isFile = (file) => statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;

function resolve(pathname) {
  const file = path.join(root, pathname);
  if (file !== root && !file.startsWith(root + path.sep)) return null;
  if (isFile(file)) return file;
  return path.extname(pathname) ? null : path.join(root, "index.html");
}

http
  .createServer((req, res) => {
    let pathname;
    try {
      pathname = decodeURIComponent(new URL(req.url, "http://127.0.0.1").pathname);
    } catch {
      return res.writeHead(400).end();
    }
    const file = resolve(pathname);
    if (!file || !isFile(file)) return res.writeHead(404).end();
    res.writeHead(200, { "Content-Type": TYPES[path.extname(file)] ?? "application/octet-stream", "Cache-Control": "no-store" });
    createReadStream(file).pipe(res);
  })
  .listen(Number(port), "127.0.0.1", () => console.log(`[serve-spa] http://127.0.0.1:${port}`));

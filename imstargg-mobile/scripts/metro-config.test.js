/* global test, expect, __dirname */
import { spawnSync } from "node:child_process";
import path from "node:path";

/** 이 API 주소로 번들을 만들 수 있는가. */
const loads = (url) =>
  spawnSync(process.execPath, ["-e", "require('./metro.config')"], { cwd: path.join(__dirname, ".."), env: { ...process.env, EXPO_PUBLIC_API_BASE_URL: url }, encoding: "utf8" });

test.each(["https://api.imstargg.com", "http://127.0.0.1:4020"])("%s 로 만든다", (url) => {
  expect(loads(url)).toMatchObject({ status: 0 });
});

// 주소와 경로를 그대로 이으므로 끝에 `/` 가 있으면 모든 요청이 `//v1/…` 이 된다
test.each(["", "api.imstargg.com", "https://", "https://api.imstargg.com/", "https://api.imstargg.com/v1"])("'%s' 면 멈춘다", (url) => {
  expect(loads(url)).toMatchObject({ status: 1, stderr: expect.stringContaining("EXPO_PUBLIC_API_BASE_URL") });
});

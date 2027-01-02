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

/** 뿌리를 부를 때 열리는 파일. */
const rootOf = (expoGo) =>
  spawnSync(
    process.execPath,
    [
      "-e",
      `const { resolver } = require('./metro.config');
       const context = { originModulePath: require('path').resolve('src/app/_layout.tsx'), resolveRequest: () => ({ filePath: 'src' }) };
       const { filePath } = (resolver.resolveRequest ?? context.resolveRequest)(context, '~/features/root/RootProviders', 'ios');
       process.stdout.write(require('path').relative('.', filePath));`,
    ],
    { cwd: path.join(__dirname, ".."), env: { ...process.env, EXPO_PUBLIC_API_BASE_URL: "https://core-api.test", EXPO_GO: expoGo }, encoding: "utf8" },
  ).stdout;

test("글꼴을 올리는 뿌리는 Expo Go 로 열 때만 쓴다", () => {
  expect(rootOf("1")).toBe("expo-go/RootProviders.tsx");
  expect(rootOf("")).toBe("src");
});

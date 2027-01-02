/* global test, expect, beforeEach, afterEach, __dirname */
// 앱의 타입에는 Node 의 것이 없어 .js 로 둔다
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { expo } from "../app.json";
import { version } from "../package.json";

const VERSION = version.replace("-SNAPSHOT", "");
const API = "https://api.imstargg.com";
const PERMISSIONS = [
  "android.permission.INTERNET",
  "android.permission.ACCESS_NETWORK_STATE",
  "com.imstargg.app.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION",
];
const MANIFEST = "intermediates/bundle_manifest/release/processApplicationManifestReleaseForBundle/AndroidManifest.xml";
const BUNDLE = "generated/assets/react/release/index.android.bundle";
const SOURCE_MAP = "generated/sourcemaps/react/release/index.android.bundle.map";
const AAB = "outputs/bundle/release/app-release.aab";

let build;
beforeEach(() => {
  build = fs.mkdtempSync(path.join(os.tmpdir(), "check-release-"));
  write(MANIFEST, manifest());
  writeBundle(`HBC ${API} HBC`);
  write(SOURCE_MAP, "{}");
});
afterEach(() => fs.rmSync(build, { recursive: true }));

function write(file, text) {
  fs.mkdirSync(path.dirname(path.join(build, file)), { recursive: true });
  fs.writeFileSync(path.join(build, file), text);
}

/** 번들과, 그 번들이 든 AAB. */
function writeBundle(text) {
  write(BUNDLE, text);
  write("aab/base/assets/index.android.bundle", text);
  for (const abi of ["arm64-v8a", "armeabi-v7a"]) write(`aab/base/lib/${abi}/libapp.so`, abi);
  fs.mkdirSync(path.dirname(path.join(build, AAB)), { recursive: true });
  execFileSync("zip", ["-qr", path.join(build, AAB), "base"], { cwd: path.join(build, "aab") });
}

function manifest({ permissions = PERMISSIONS, name = expo.android.package, code = expo.android.versionCode, versionName = VERSION, application = "" } = {}) {
  return `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="${name}" android:versionCode="${code}" android:versionName="${versionName}">
${permissions.map((permission) => `<uses-permission android:name="${permission}" />`).join("\n")}
<application android:name="${name}.MainApplication" ${application}></application>
</manifest>`;
}

function check() {
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(__dirname, "check-release.mjs"), build], { encoding: "utf8" });
  return { status, stdout, stderr };
}

test("모두 맞으면 지나간다", () => {
  expect(check()).toEqual({ status: 0, stdout: `check-release ok: ${VERSION} (versionCode ${expo.android.versionCode})\n`, stderr: "" });
});

test("권한이 하나 늘면 그 이름을 적고 실패한다", () => {
  write(MANIFEST, manifest({ permissions: [...PERMISSIONS, "android.permission.VIBRATE"] }));
  expect(check()).toMatchObject({ status: 1, stderr: expect.stringContaining("android.permission.VIBRATE") });
});

test("운영 주소가 없는 번들이면 실패한다", () => {
  writeBundle("HBC https://staging.imstargg.com HBC");
  expect(check()).toMatchObject({ status: 1, stderr: expect.stringContaining(`번들에 ${API} 이 없다`) });
});

test("versionCode 가 app.json 과 다르면 실패한다", () => {
  write(MANIFEST, manifest({ code: expo.android.versionCode + 1 }));
  expect(check()).toMatchObject({ status: 1, stderr: expect.stringContaining(`android:versionCode 가 ${expo.android.versionCode + 1} 다`) });
});

test("소스맵이 없으면 실패한다", () => {
  fs.rmSync(path.join(build, SOURCE_MAP));
  expect(check()).toMatchObject({ status: 1, stderr: expect.stringContaining(`${SOURCE_MAP} 이 없다`) });
});

test("앞 빌드의 AAB 면 실패한다", () => {
  write(BUNDLE, `HBC ${API} HBC 고친 화면`);
  expect(check()).toMatchObject({ status: 1, stderr: expect.stringContaining("앞 빌드의 AAB") });
});

test("매니페스트가 없으면 실패한다", () => {
  fs.rmSync(path.join(build, MANIFEST));
  expect(check()).toMatchObject({ status: 1, stderr: expect.stringContaining("AndroidManifest.xml 이 없다") });
});

test.each([
  [
    "API 23 부터의 권한이 늘었다",
    () => write(MANIFEST, manifest().replace("<application", '<uses-permission-sdk-23 android:name="android.permission.VIBRATE" />\n<application')),
    "android.permission.VIBRATE",
  ],
  ["정한 권한이 빠졌다", () => write(MANIFEST, manifest({ permissions: PERMISSIONS.slice(1) })), "android.permission.INTERNET"],
  ["패키지가 다르다", () => write(MANIFEST, manifest({ name: "com.imstargg.other" })), "com.imstargg.other"],
  ["버전이 다르다", () => write(MANIFEST, manifest({ versionName: "0.9.0" })), "0.9.0"],
  ["디버그 빌드다", () => write(MANIFEST, manifest({ application: 'android:debuggable="true"' })), "debuggable"],
  ["시험 주소가 들어 있다", () => writeBundle(`${API} https://core-api.test`), "https://core-api.test"],
  ["이 컴퓨터의 주소가 들어 있다", () => writeBundle(`${API} http://127.0.0.1:4020`), "http://127.0.0.1"],
  ["갤러리가 들어 있다", () => writeBundle(`${API} parts-gallery`), "갤러리"],
  ["번들이 없다", () => fs.rmSync(path.join(build, BUNDLE)), `${BUNDLE} 이 없다`],
  ["AAB 가 없다", () => fs.rmSync(path.join(build, AAB)), `${AAB} 이 없다`],
  ["AAB 안에 번들이 없다", () => write(AAB, "빈 파일"), "AAB 안에 base/assets/index.android.bundle 이 없다"],
  ["휴대폰용으로 한 종류만 만든 AAB 다", () => execFileSync("zip", ["-qd", path.join(build, AAB), "base/lib/armeabi-v7a/*"]), "AAB 안에 base/lib/armeabi-v7a/ 가 없다"],
  ["소스맵이 비었다", () => write(SOURCE_MAP, ""), `${SOURCE_MAP} 이 비었다`],
])("%s: 실패한다", (_, spoil, reason) => {
  spoil();
  expect(check()).toMatchObject({ status: 1, stderr: expect.stringContaining(reason) });
});

test("틀린 것을 모두 적는다", () => {
  write(MANIFEST, manifest({ code: expo.android.versionCode + 1 }));
  [BUNDLE, SOURCE_MAP, AAB].forEach((file) => fs.rmSync(path.join(build, file)));
  const { stderr } = check();
  ["android:versionCode 가", ...[BUNDLE, SOURCE_MAP, AAB].map((file) => `${file} 이 없다`)].forEach((reason) => expect(stderr).toContain(reason));
});

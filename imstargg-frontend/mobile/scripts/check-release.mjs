// 스토어에 올릴 AAB 가 정한 대로 만들어졌는지 본다. 틀린 것을 모두 적고 종료 코드 1. 볼 파일이 없어도 틀린 것이다.
// 사용: node scripts/check-release.mjs [빌드 폴더]   (:app:bundleRelease 뒤에)
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { crc32 } from "node:zlib";
import { AndroidConfig } from "expo/config-plugins";

const SCRIPTS = path.dirname(fileURLToPath(import.meta.url));
const APP = path.join(SCRIPTS, "..");
const BUILD = path.resolve(process.argv[2] ?? path.join(APP, "android/app/build"));

const readJson = (file) => JSON.parse(fs.readFileSync(path.join(APP, file), "utf8"));
const { android } = readJson("app.json").expo;
const versionName = readJson("package.json").version.replace("-SNAPSHOT", "");

/** 앱이 쓰는 권한 전부. 라이브러리가 더한 것은 쓰는지 보고, 쓰지 않으면 app.json 의 blockedPermissions 로 뺀다. */
const PERMISSIONS = [
  "android.permission.INTERNET",
  "android.permission.ACCESS_NETWORK_STATE",
  `${android.package}.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`,
];
const API = "https://api.imstargg.com";
const TEST_APIS = ["https://core-api.test", "http://127.0.0.1"];

/** 휴대폰의 종류. 휴대폰에 깔 때처럼 하나만 만들면 나머지 휴대폰은 스토어에서 앱을 찾지 못한다. */
const ABIS = ["arm64-v8a", "armeabi-v7a"];

const BUNDLE = "generated/assets/react/release/index.android.bundle";
const SOURCE_MAP = "generated/sourcemaps/react/release/index.android.bundle.map";
const AAB = "outputs/bundle/release/app-release.aab";
/** 가운데 폴더는 Gradle 의 태스크 이름이다. */
const MANIFEST = "intermediates/bundle_manifest/release/*/AndroidManifest.xml";

const problems = [];
/** 파일의 자리. 없으면 적는다. */
const found = (pattern) => {
  const [file] = fs.globSync(pattern, { cwd: BUILD });
  if (!file) problems.push(`${pattern} 이 없다`);
  return file && path.join(BUILD, file);
};
const [manifestFile, bundleFile, sourceMapFile, aabFile] = [MANIFEST, BUNDLE, SOURCE_MAP, AAB].map(found);
const bundle = bundleFile && fs.readFileSync(bundleFile);

if (manifestFile) await checkManifest(manifestFile);
if (bundle) checkBundle(bundle);
if (sourceMapFile && !fs.statSync(sourceMapFile).size) problems.push(`${SOURCE_MAP} 이 비었다`);
if (bundle && aabFile) checkAab(aabFile, bundle);

if (problems.length) {
  for (const problem of problems) console.error(`[check-release] ${problem}`);
  process.exit(1);
}
console.log(`check-release ok: ${versionName} (versionCode ${android.versionCode})`);

async function checkManifest(file) {
  const { manifest } = await AndroidConfig.Manifest.readAndroidManifestAsync(file);
  const permissions = [...(manifest["uses-permission"] ?? []), ...(manifest["uses-permission-sdk-23"] ?? [])].map(({ $ }) => $["android:name"]);
  const extra = permissions.filter((name) => !PERMISSIONS.includes(name));
  const missing = PERMISSIONS.filter((name) => !permissions.includes(name));
  if (extra.length) problems.push(`정하지 않은 권한이 있다: ${extra.join(", ")}`);
  if (missing.length) problems.push(`있어야 할 권한이 없다: ${missing.join(", ")}`);

  const expected = { package: android.package, "android:versionCode": String(android.versionCode), "android:versionName": versionName };
  for (const [key, value] of Object.entries(expected)) {
    if (manifest.$[key] !== value) problems.push(`${key} 가 ${manifest.$[key]} 다. app.json 과 package.json 은 ${value} 다`);
  }
  if (manifest.application[0].$["android:debuggable"] === "true") problems.push("debuggable 이다");
}

function checkBundle(bundle) {
  if (!bundle.includes(API)) problems.push(`번들에 ${API} 이 없다`);
  for (const api of TEST_APIS) if (bundle.includes(api)) problems.push(`번들에 ${api} 이 있다`);
  const gallery = spawnSync(process.execPath, [path.join(SCRIPTS, "check-bundle.mjs"), path.join(BUILD, "generated/assets")], { encoding: "utf8" });
  if (gallery.status !== 0) problems.push(gallery.stderr.trim());
}

/** 압축을 풀지 않고 목록의 이름과 CRC 로 본다. */
function checkAab(file, bundle) {
  const entry = "base/assets/index.android.bundle";
  const { stdout } = spawnSync("unzip", ["-v", file], { encoding: "utf8" });
  const packed = stdout.match(/([0-9a-f]{8}) +base\/assets\/index\.android\.bundle$/m)?.[1];
  if (!packed) problems.push(`AAB 안에 ${entry} 이 없다`);
  else if (parseInt(packed, 16) !== crc32(bundle)) problems.push("AAB 안의 번들이 폴더의 번들과 다르다. 앞 빌드의 AAB 다");
  for (const abi of ABIS) if (!stdout.includes(` base/lib/${abi}/`)) problems.push(`AAB 안에 base/lib/${abi}/ 가 없다`);
}

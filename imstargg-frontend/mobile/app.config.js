// 버전의 원본은 package.json 이다. 스토어는 숫자 세 개만 받으므로 -SNAPSHOT 은 뗀다. 나머지는 app.json 에 적는다.
const { AndroidConfig, withAndroidManifest } = require("expo/config-plugins");
const { version } = require("./package.json");

/** 언어가 아랍어 · 히브리어인 기기에서 화면의 좌우가 뒤집히지 않게 한다. */
const withoutRtl = (config) =>
  withAndroidManifest(config, (mod) => {
    AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults).$["android:supportsRtl"] = "false";
    return mod;
  });

/** 부품을 늘어놓는 갤러리(pnpm gallery)는 라우터의 뿌리를 바꿔 연다. GALLERY=1 이 아니면 번들에 들어가지 않는다. */
const withGallery = (plugin) => (plugin[0] === "expo-router" ? ["expo-router", { ...plugin[1], root: "./gallery/app" }] : plugin);

module.exports = ({ config }) =>
  withoutRtl({
    ...config,
    version: version.replace("-SNAPSHOT", ""),
    plugins: process.env.GALLERY === "1" ? config.plugins.map(withGallery) : config.plugins,
  });

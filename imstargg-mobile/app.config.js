// 버전의 원본은 package.json 이다. 스토어는 숫자 세 개만 받으므로 -SNAPSHOT 은 뗀다. 나머지는 app.json 에 적는다.
const { version } = require("./package.json");

module.exports = ({ config }) => ({ ...config, version: version.replace("-SNAPSHOT", "") });

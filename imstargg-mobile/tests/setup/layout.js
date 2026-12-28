// Jest 의 View 에는 자리를 재는 함수가 없어 누른 자리에 뜨는 창을 열면 멈춘다. 모두 화면 하나 크기로 답한다. 자리 셈은 src/ds/overlay/place.test.ts 가 본다.
const { View } = require("react-native");

View.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, width: 412, height: 915 });

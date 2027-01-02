/* global beforeEach */
const { Dimensions, View } = require("react-native");

/** 시안의 안드로이드 기기. */
const PHONE = { width: 412, height: 915 };

// Jest 의 창은 폭 750 에 글자 2배다. 시험이 창을 바꿔도 다음 시험은 다시 이 기기에서 시작한다
beforeEach(() => Dimensions.set({ window: { ...PHONE, scale: 2.625, fontScale: 1 } }));

// Jest 의 View 에는 자리를 재는 함수가 없어 누른 자리에 뜨는 창을 열면 멈춘다. 모두 화면 하나 크기로 답한다. 자리 셈은 src/ds/overlay/place.test.ts 가 본다.
View.prototype.getBoundingClientRect = () => ({ x: 0, y: 0, ...PHONE });

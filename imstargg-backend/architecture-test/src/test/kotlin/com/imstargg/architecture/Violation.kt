package com.imstargg.architecture

/**
 * 검사가 짚은 위반 한 건(`docs/superpowers/specs/2026-11-13-domain-centric-structure-design.md` §8.3).
 *
 * - [source]: 출발 파일. `패키지 경로/파일 이름`(예: `com/imstargg/archexample/api/operation/implement/ExOperationPeek.kt`)
 * - [target]: 대상 타입의 전체 이름. 쓰기 검사는 `타입#메서드`
 */
data class Violation(
    val rule: String,
    val source: String,
    val target: String,
)

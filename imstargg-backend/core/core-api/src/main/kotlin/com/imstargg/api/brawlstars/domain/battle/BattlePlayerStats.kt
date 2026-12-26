package com.imstargg.api.brawlstars.domain.battle

/** 팀원의 전투 수치. 값이 없는 전투(공식 API 가 주지 않는 쇼다운 · 듀얼, 저장을 시작하기 전)에는 이 묶음이 통째로 없다. */
data class BattlePlayerStats(
    val kills: Int,
    val deaths: Int,
    val damageDealt: Int,
)

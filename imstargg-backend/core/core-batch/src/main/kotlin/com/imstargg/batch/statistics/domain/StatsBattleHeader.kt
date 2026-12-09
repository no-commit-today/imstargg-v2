package com.imstargg.batch.statistics.domain

import java.time.Instant
import java.time.LocalDate

/** 결과형·순위형 전투가 함께 갖는 전투 한 판의 값. 팀 구성은 담지 않는다. */
data class StatsBattleHeader(
    val id: Long,
    val battleKey: String,
    val battleAt: Instant,
    val battleDate: LocalDate,
    val eventBrawlStarsId: Long,
    val eventModeBrawlStarsId: Long,
    val eventMap: String,
    val eventMode: String,
    val mode: String,
    val type: String,
    val playerBrawlStarsTag: String,
    val trophyChange: Int,
)

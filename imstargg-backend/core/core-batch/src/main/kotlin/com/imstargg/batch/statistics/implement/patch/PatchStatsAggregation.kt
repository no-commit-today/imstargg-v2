package com.imstargg.batch.statistics.implement.patch

import com.imstargg.batch.statistics.domain.StatsBattle
import com.imstargg.batch.statistics.domain.StatsBotMonitor
import com.imstargg.batch.statistics.domain.patch.PatchStatsAggregator
import com.imstargg.batch.statistics.domain.patch.PatchStatsTable
import com.imstargg.core.enums.StatsType

/** 통계 유형 하나를 집계 잡에 꽂는 묶음. */
class PatchStatsAggregation<TBattle : StatsBattle>(
    val statsType: StatsType,
    /** 봇 감시 알림 제목에 쓰는 잡 이름. */
    val jobName: String,
    val table: PatchStatsTable,
    val reader: StatsBattleReader<TBattle>,
    val createAggregator: () -> PatchStatsAggregator<TBattle>,
    /** 봇 감시를 만드는 자리. null 이면 그 유형은 감시하지 않는다. */
    val createBotMonitor: (() -> StatsBotMonitor<TBattle>)? = null,
)

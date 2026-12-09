package com.imstargg.batch.brawlstars.domain.battle

import com.imstargg.core.enums.RankedSeason
import com.imstargg.support.datetime.KOREA_ZONE
import java.time.Instant
import java.time.OffsetDateTime

class RankedSeasonCache {
    private val seasons: MutableList<RankedSeason> = mutableListOf()

    fun get(battleAt: Instant): RankedSeason {
        val battleTime = OffsetDateTime.ofInstant(battleAt, KOREA_ZONE)
        seasons.find { !battleTime.isBefore(it.startAt) && !battleTime.isAfter(it.endAt) }?.let { return it }

        val season = RankedSeason.of(battleTime)
        return seasons.find { it.id == season.id } ?: season.also { seasons.add(it) }
    }
}

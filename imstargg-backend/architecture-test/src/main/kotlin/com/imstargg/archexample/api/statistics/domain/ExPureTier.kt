package com.imstargg.archexample.api.statistics.domain

import com.imstargg.archexample.api.brawlstars.domain.ExBrawler
import com.imstargg.archexample.core.enums.ExMode
import com.imstargg.archexample.support.datetime.exKoreaToday
import java.time.Instant
import kotlin.math.max

class ExPureTier(
    private val brawler: ExBrawler,
    private val mode: ExMode,
) {
    fun at(): Instant = Instant.now()

    fun biggest(
        a: Int,
        b: Int,
    ): Int = max(a, b)

    fun today(): String = exKoreaToday().toString()
}

package com.imstargg.api.brawlstars.domain.brawler

import com.imstargg.api.brawlstars.domain.BrawlStarsId

data class Brawlers(
    private val brawlers: List<Brawler>,
) {
    private val brawlersById: Map<BrawlStarsId, Brawler> = brawlers.associateBy { it.id }

    fun find(id: BrawlStarsId): Brawler? = brawlersById[id]

    /** 만들 때 받은 순서 그대로다. */
    fun all(): List<Brawler> = brawlers
}

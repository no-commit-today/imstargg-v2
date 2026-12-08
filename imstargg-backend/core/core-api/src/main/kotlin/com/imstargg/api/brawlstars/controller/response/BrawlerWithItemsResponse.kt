package com.imstargg.api.brawlstars.controller.response

import com.imstargg.api.brawlstars.domain.brawler.BrawlerWithItems

data class BrawlerWithItemsResponse(
    val brawler: BrawlerResponse,
    val items: BrawlerItemsResponse,
) {
    companion object {
        fun of(brawlerWithItems: BrawlerWithItems) =
            BrawlerWithItemsResponse(
                brawler = BrawlerResponse.of(brawlerWithItems.brawler),
                items = BrawlerItemsResponse.of(brawlerWithItems.items),
            )
    }
}

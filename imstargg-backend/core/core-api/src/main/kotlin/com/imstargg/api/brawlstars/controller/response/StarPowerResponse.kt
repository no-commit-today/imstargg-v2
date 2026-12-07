package com.imstargg.api.brawlstars.controller.response

import com.fasterxml.jackson.annotation.JsonInclude
import com.imstargg.api.brawlstars.domain.brawler.StarPower

data class StarPowerResponse(
    val id: Long,
    val name: MessagesResponse,
    val imageUrl: String?,
    @get:JsonInclude(JsonInclude.Include.NON_NULL)
    val buffyStateImageUrl: String?,
) {
    companion object {
        fun of(starPower: StarPower) =
            StarPowerResponse(
                id = starPower.id.value,
                name = MessagesResponse.of(starPower.name),
                imageUrl = starPower.imageUrl,
                buffyStateImageUrl = starPower.buffyStateImageUrl,
            )
    }
}

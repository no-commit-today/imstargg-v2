package com.imstargg.api.brawlstars.controller.response

import com.fasterxml.jackson.annotation.JsonInclude
import com.imstargg.api.brawlstars.domain.brawler.HyperCharge

data class HyperChargeResponse(
    val id: Long,
    val name: MessagesResponse,
    val imageUrl: String?,
    @get:JsonInclude(JsonInclude.Include.NON_NULL)
    val buffyStateImageUrl: String?,
) {
    companion object {
        fun of(hyperCharge: HyperCharge) =
            HyperChargeResponse(
                id = hyperCharge.id.value,
                name = MessagesResponse.of(hyperCharge.name),
                imageUrl = hyperCharge.imageUrl,
                buffyStateImageUrl = hyperCharge.buffyStateImageUrl,
            )
    }
}

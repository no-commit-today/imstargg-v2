package com.imstargg.api.brawlstars.controller.response

import com.fasterxml.jackson.annotation.JsonInclude
import com.imstargg.api.brawlstars.domain.brawler.Gadget

data class GadgetResponse(
    val id: Long,
    val name: MessagesResponse,
    val imageUrl: String?,
    @get:JsonInclude(JsonInclude.Include.NON_NULL)
    val buffyStateImageUrl: String?,
) {
    companion object {
        fun of(gadget: Gadget) =
            GadgetResponse(
                id = gadget.id.value,
                name = MessagesResponse.of(gadget.name),
                imageUrl = gadget.imageUrl,
                buffyStateImageUrl = gadget.buffyStateImageUrl,
            )
    }
}

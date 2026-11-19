package com.imstargg.core.admin.response

import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType

/**
 * 이미지 등록 대상 가운데 등록되지 않은 id. `registeredCount` 는 대상 가운데 등록된 수라서,
 * 대상에 없는 id 로 올려 둔 이미지는 세지 않는다.
 */
data class UnregisteredImagesResponse(
    val type: BrawlStarsImageType,
    val targetCount: Int,
    val registeredCount: Int,
    val unregisteredBrawlStarsIds: List<Long>,
)

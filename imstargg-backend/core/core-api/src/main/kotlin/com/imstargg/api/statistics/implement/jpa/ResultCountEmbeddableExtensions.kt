package com.imstargg.api.statistics.implement.jpa

import com.imstargg.api.statistics.domain.ResultCount
import com.imstargg.infrastructure.db.core.statistics.ResultCountEmbeddable

fun ResultCountEmbeddable.toResultCount() =
    ResultCount(
        victoryCount = victoryCount,
        defeatCount = defeatCount,
        drawCount = drawCount,
    )

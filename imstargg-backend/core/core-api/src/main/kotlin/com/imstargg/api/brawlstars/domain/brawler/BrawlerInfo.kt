package com.imstargg.api.brawlstars.domain.brawler

import com.imstargg.api.brawlstars.domain.BrawlStarsId

/** 브롤러 정보 문서. 속을 읽지 않고 통째로 내려 준다. */
data class BrawlerInfo(
    val brawlerId: BrawlStarsId,
    val document: Map<String, Any?>,
)

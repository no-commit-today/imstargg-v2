package com.imstargg.worker.brawlstars.domain.collection

/** 팀원 한 명이 밴한 브롤러. 이름은 응답에 없으면 null 이다. */
data class CollectionFullBattleBannedBrawler(
    val brawlStarsId: Long,
    val name: String?,
)

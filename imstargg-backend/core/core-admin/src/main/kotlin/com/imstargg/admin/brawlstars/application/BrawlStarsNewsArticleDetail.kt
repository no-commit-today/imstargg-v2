package com.imstargg.admin.brawlstars.application

import com.imstargg.infrastructure.db.core.brawlstars.news.BrawlStarsNewsArticleEntity

data class BrawlStarsNewsArticleDetail(
    val entity: BrawlStarsNewsArticleEntity,
    val previous: BrawlStarsNewsArticleEntity?,
)

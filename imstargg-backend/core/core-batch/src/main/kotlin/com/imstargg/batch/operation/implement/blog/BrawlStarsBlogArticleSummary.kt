package com.imstargg.batch.operation.implement.blog

import com.imstargg.infrastructure.db.core.operation.news.BrawlStarsNewsArticleLinkEmbeddable
import java.time.Instant

/** 공식 블로그 목록의 글 한 건. */
data class BrawlStarsBlogArticleSummary(
    val title: String,
    val link: BrawlStarsNewsArticleLinkEmbeddable,
    val publishedAt: Instant,
)

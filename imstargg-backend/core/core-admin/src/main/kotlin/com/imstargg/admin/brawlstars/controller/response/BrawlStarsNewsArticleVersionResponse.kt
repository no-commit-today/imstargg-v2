package com.imstargg.admin.brawlstars.controller.response

import com.imstargg.admin.brawlstars.domain.AdminBrawlStarsNewsArticleSummary
import java.time.Instant

data class BrawlStarsNewsArticleVersionResponse(
    val id: Long,
    val linkUrl: String,
    val title: String,
    val publishedAt: Instant,
    val seenAt: Instant,
) {
    companion object {
        fun of(summary: AdminBrawlStarsNewsArticleSummary): BrawlStarsNewsArticleVersionResponse =
            BrawlStarsNewsArticleVersionResponse(
                id = summary.id,
                linkUrl = summary.linkUrl,
                title = summary.title,
                publishedAt = summary.publishedAt,
                seenAt = summary.seenAt,
            )
    }
}

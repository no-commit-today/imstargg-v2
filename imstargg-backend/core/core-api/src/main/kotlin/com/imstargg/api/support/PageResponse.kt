package com.imstargg.api.support

import com.imstargg.api.support.Page

data class PageResponse<T>(
    val content: List<T>,
    val totalElementCount: Long,
) {
    companion object {
        fun <T> from(page: Page<T>): PageResponse<T> =
            PageResponse(
                content = page.content,
                totalElementCount = page.totalElementCount,
            )
    }
}

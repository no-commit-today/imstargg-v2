package com.imstargg.api.support

data class SliceResponse<T>(
    val content: List<T>,
    val hasNext: Boolean,
) {
    companion object {
        fun <T> from(slice: Slice<T>): SliceResponse<T> =
            SliceResponse(
                content = slice.content,
                hasNext = slice.hasNext,
            )
    }
}

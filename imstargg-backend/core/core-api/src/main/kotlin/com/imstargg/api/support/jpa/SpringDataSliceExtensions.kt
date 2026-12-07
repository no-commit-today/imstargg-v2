package com.imstargg.api.support.jpa

import com.imstargg.api.support.Slice
import org.springframework.data.domain.Slice as SpringDataSlice

fun <T : Any> SpringDataSlice<T>.toSlice(): Slice<T> =
    Slice(
        content = content,
        hasNext = hasNext(),
    )

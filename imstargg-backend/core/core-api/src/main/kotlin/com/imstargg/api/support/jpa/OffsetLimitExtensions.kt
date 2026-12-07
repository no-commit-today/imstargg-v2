package com.imstargg.api.support.jpa

import com.imstargg.api.support.OffsetLimit
import org.springframework.data.domain.Pageable

fun OffsetLimit.toPageable(): Pageable = OffsetBasedPageRequest(offset = offset, limit = limit)

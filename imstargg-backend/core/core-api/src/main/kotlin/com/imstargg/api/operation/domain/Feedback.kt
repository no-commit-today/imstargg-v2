package com.imstargg.api.operation.domain

import com.imstargg.core.enums.operation.FeedbackRating
import java.time.Instant

data class Feedback(
    val id: Long,
    val rating: FeedbackRating,
    val content: String,
    val submittedAt: Instant,
    val checked: Boolean,
)

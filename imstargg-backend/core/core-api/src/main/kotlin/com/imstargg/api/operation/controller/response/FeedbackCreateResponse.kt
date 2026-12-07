package com.imstargg.api.operation.controller.response

import com.imstargg.api.operation.domain.Feedback

data class FeedbackCreateResponse(
    val id: Long,
) {
    companion object {
        fun of(feedback: Feedback): FeedbackCreateResponse = FeedbackCreateResponse(id = feedback.id)
    }
}

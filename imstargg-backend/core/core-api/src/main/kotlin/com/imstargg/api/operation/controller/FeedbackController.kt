package com.imstargg.api.operation.controller

import com.imstargg.api.operation.application.FeedbackService
import com.imstargg.api.operation.controller.request.FeedbackCreateRequest
import com.imstargg.api.operation.controller.response.FeedbackCreateResponse
import jakarta.validation.Valid
import org.springframework.http.HttpStatus
import org.springframework.http.ResponseEntity
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RestController

@RestController
class FeedbackController(
    private val feedbackService: FeedbackService,
) {
    @PostMapping("/v1/feedback")
    fun create(
        @Valid @RequestBody request: FeedbackCreateRequest,
    ): ResponseEntity<FeedbackCreateResponse> {
        val feedback =
            feedbackService.submit(
                rating = requireNotNull(request.rating),
                content = request.content,
            )
        return ResponseEntity.status(HttpStatus.CREATED).body(FeedbackCreateResponse.of(feedback))
    }
}

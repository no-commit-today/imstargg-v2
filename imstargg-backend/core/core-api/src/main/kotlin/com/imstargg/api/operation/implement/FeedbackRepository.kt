package com.imstargg.api.operation.implement

import com.imstargg.api.operation.domain.Feedback
import com.imstargg.api.operation.domain.FeedbackCreate
import com.imstargg.infrastructure.db.core.operation.FeedbackEntity
import com.imstargg.infrastructure.db.core.operation.FeedbackJpaRepository
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional

@Repository
@Transactional(readOnly = true)
class FeedbackRepository(
    private val jpaRepository: FeedbackJpaRepository,
) {
    @Transactional
    fun save(command: FeedbackCreate): Feedback {
        val entity =
            FeedbackEntity(
                rating = command.rating,
                content = command.content,
                submittedAt = command.submittedAt,
            )
        val saved = jpaRepository.save(entity)
        return saved.toDomain()
    }

    private fun FeedbackEntity.toDomain(): Feedback =
        Feedback(
            id = requireNotNull(id) { "Feedback id must not be null after save" },
            rating = rating,
            content = content,
            submittedAt = submittedAt,
            checked = checked,
        )
}

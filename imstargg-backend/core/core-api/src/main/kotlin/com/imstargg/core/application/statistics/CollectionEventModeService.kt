package com.imstargg.core.application.statistics

import com.imstargg.core.domain.statistics.CollectionEventModeTypes
import org.springframework.stereotype.Service

@Service
class CollectionEventModeService(
    private val collectionEventModeRepository: CollectionEventModeRepository,
) {
    fun getTypes(): CollectionEventModeTypes = collectionEventModeRepository.findAll()
}

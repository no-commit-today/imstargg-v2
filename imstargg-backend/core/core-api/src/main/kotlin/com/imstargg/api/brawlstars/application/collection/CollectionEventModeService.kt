package com.imstargg.api.brawlstars.application.collection

import com.imstargg.api.brawlstars.domain.collection.CollectionEventModeTypes
import com.imstargg.api.brawlstars.implement.collection.CollectionEventModeRepository
import org.springframework.stereotype.Service

@Service
class CollectionEventModeService(
    private val collectionEventModeRepository: CollectionEventModeRepository,
) {
    fun getTypes(): CollectionEventModeTypes = collectionEventModeRepository.findAll()
}

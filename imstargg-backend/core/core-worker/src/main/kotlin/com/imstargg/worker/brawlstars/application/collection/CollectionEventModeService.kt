package com.imstargg.worker.brawlstars.application.collection

import com.imstargg.worker.brawlstars.implement.collection.CollectionEventModeSnapshot
import org.springframework.stereotype.Service

@Service
class CollectionEventModeService(
    private val collectionEventModeSnapshot: CollectionEventModeSnapshot,
) {
    fun reload() {
        collectionEventModeSnapshot.reload()
    }
}

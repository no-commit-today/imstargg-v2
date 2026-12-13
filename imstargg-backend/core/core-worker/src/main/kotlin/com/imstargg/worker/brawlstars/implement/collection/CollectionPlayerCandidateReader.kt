package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import org.springframework.stereotype.Component
import kotlin.random.Random

/** 풀에서 ID 를 무작위로 골라 정확히 일치하는 줄만 읽는다. 조건(표시 · 상태)은 걸지 않는다. */
@Component
class CollectionPlayerCandidateReader(
    private val collectionPlayerRepository: CollectionPlayerJpaRepository,
    private val random: Random,
) {
    /** ID 를 [idCount] 번 고른다. 같은 ID 가 두 번 나오면 한 번으로 친다. 풀이 비었으면 idCount 0. */
    fun read(idCount: Int): CollectionPlayerCandidates {
        val maxId = collectionPlayerRepository.findTopByOrderByIdDesc()?.id ?: return EMPTY
        val ids = (1..idCount).map { random.nextLong(1, maxId + 1) }.toSet()
        val players =
            collectionPlayerRepository
                .findAllById(ids)
                // DB 가 주는 차례는 정해져 있지 않으므로 ID 로 놓은 뒤 섞는다 — 차례가 random 으로만 정해진다
                .sortedBy { it.id }
                .shuffled(random)
        return CollectionPlayerCandidates(idCount = ids.size, players = players)
    }

    private companion object {
        val EMPTY = CollectionPlayerCandidates(idCount = 0, players = emptyList())
    }
}

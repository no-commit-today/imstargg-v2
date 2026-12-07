package com.imstargg.api.brawlstars.implement.collection

import com.imstargg.CoreApiContextTest
import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.support.CacheNames
import com.imstargg.core.enums.BattleEventModeResultType
import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionEventModeEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionEventModeJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.cache.CacheManager

class CollectionEventModeRepositoryTest(
    private val sut: CollectionEventModeRepository,
    private val cleanUp: CleanUp,
    private val collectionEventModeJpaRepository: CollectionEventModeJpaRepository,
    private val cacheManager: CacheManager,
) : CoreApiContextTest() {
    @BeforeEach
    fun setUp() {
        cleanUp.all()
        cacheManager.getCache(CacheNames.COLLECTION_EVENT_MODE)?.clear()
    }

    @AfterEach
    fun tearDown() {
        cacheManager.getCache(CacheNames.COLLECTION_EVENT_MODE)?.clear()
    }

    @Test
    fun `수집 모드 목록을 캐시를 거쳐 읽는다`() {
        // given
        collectionEventModeJpaRepository.save(CollectionEventModeEntity(20L, CollectionEventModeType.RESULT_3VS3))
        collectionEventModeJpaRepository.save(CollectionEventModeEntity(6L, CollectionEventModeType.SOLO_SHOWDOWN))

        // when
        val result = sut.findAll()

        // then
        assertThat(result.resultTypeOf(BrawlStarsId(20))).isEqualTo(BattleEventModeResultType.RESULT)
        assertThat(result.resultTypeOf(BrawlStarsId(6))).isEqualTo(BattleEventModeResultType.RANK)
        assertThat(result.resultTypeOf(BrawlStarsId(25))).isNull()
    }
}

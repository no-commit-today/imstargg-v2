package com.imstargg.admin.brawlstars.application.collection

import com.imstargg.CoreAdminContextTest
import com.imstargg.core.enums.CollectionEventModeType
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionEventModeJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventModeEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventModeJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.assertThrows
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.http.HttpStatus
import org.springframework.web.server.ResponseStatusException

class CollectionEventModeServiceTest
    @Autowired
    constructor(
        private val sut: CollectionEventModeService,
        private val battleEventModeJpaRepository: BattleEventModeJpaRepository,
        private val collectionEventModeJpaRepository: CollectionEventModeJpaRepository,
        private val cleanUp: CleanUp,
    ) : CoreAdminContextTest() {
        @BeforeEach
        fun setUp() {
            battleEventModeJpaRepository.save(BattleEventModeEntity(brawlStarsId = 20L, brawlStarsName = "knockout"))
        }

        @AfterEach
        fun tearDown() {
            cleanUp.all()
        }

        @Test
        fun `유형을 지정하면 행이 생긴다`() {
            // when
            sut.updateType(20L, CollectionEventModeType.RESULT_3VS3)

            // then
            assertThat(sut.findAllTypes()).isEqualTo(mapOf(20L to CollectionEventModeType.RESULT_3VS3))
        }

        @Test
        fun `같은 모드에 다시 지정하면 행은 하나이고 마지막 유형이다`() {
            // given
            sut.updateType(20L, CollectionEventModeType.RESULT_3VS3)

            // when
            sut.updateType(20L, CollectionEventModeType.SOLO_SHOWDOWN)

            // then
            assertThat(collectionEventModeJpaRepository.count()).isEqualTo(1)
            assertThat(sut.findAllTypes()[20L]).isEqualTo(CollectionEventModeType.SOLO_SHOWDOWN)
        }

        @Test
        fun `null 로 지정하면 행을 지운다`() {
            // given
            sut.updateType(20L, CollectionEventModeType.RESULT_3VS3)

            // when
            sut.updateType(20L, null)

            // then
            assertThat(sut.findAllTypes()).isEmpty()
        }

        @Test
        fun `행이 없을 때 null 로 지정해도 오류가 없다`() {
            // when
            sut.updateType(20L, null)

            // then
            assertThat(sut.findAllTypes()).isEmpty()
        }

        @Test
        fun `등록되지 않은 모드면 404 다`() {
            // when
            val exception = assertThrows<ResponseStatusException> { sut.updateType(999L, CollectionEventModeType.RESULT_3VS3) }

            // then
            assertThat(exception.statusCode).isEqualTo(HttpStatus.NOT_FOUND)
        }
    }

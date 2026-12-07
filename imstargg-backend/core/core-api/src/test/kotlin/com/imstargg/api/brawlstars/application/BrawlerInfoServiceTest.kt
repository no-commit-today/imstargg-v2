package com.imstargg.api.brawlstars.application

import com.imstargg.CoreApiContextTest
import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.support.CacheNames
import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerInfoJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.BrawlerInfoEntityFixture.Companion.aBrawlerInfoEntity
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.cache.CacheManager

class BrawlerInfoServiceTest(
    private val sut: BrawlerInfoService,
    private val cleanUp: CleanUp,
    private val brawlerInfoJpaRepository: BrawlerInfoJpaRepository,
    private val cacheManager: CacheManager,
) : CoreApiContextTest() {
    @BeforeEach
    fun setUp() {
        cleanUp.all()
        cacheManager.getCache(CacheNames.BRAWLER_INFO)?.clear()
    }

    @Test
    fun `저장된 문서를 그대로 준다`() {
        // given
        val document =
            mapOf(
                "brawlStarsId" to 16000000,
                "documentVersion" to 1,
                "gameVersion" to "63.199",
                "level" to 11,
                "gadgets" to
                    listOf(
                        mapOf(
                            "brawlStarsId" to 23000255,
                            "description" to
                                mapOf(
                                    "sentence" to "{VALUE1} 회복한다",
                                    "values" to mapOf("VALUE1" to null),
                                ),
                        ),
                    ),
            )
        brawlerInfoJpaRepository.save(
            aBrawlerInfoEntity()
                .withBrawlerBrawlStarsId(16000000L)
                .withDocument(document)
                .build(),
        )

        // when
        val result = sut.get(BrawlStarsId(16000000L))

        // then
        assertThat(result.brawlerId).isEqualTo(BrawlStarsId(16000000L))
        assertThat(result.document).isEqualTo(document)
    }

    @Test
    fun `문서가 없으면 NOT_FOUND 다`() {
        // when
        val exception =
            catchThrowableOfType(CoreException::class.java) {
                sut.get(BrawlStarsId(16000000L))
            }

        // then
        assertThat(exception.errorType).isEqualTo(ErrorType.NOT_FOUND)
    }

    @Test
    fun `없음을 조회한 뒤에 저장하면 다음 조회는 문서를 준다`() {
        // given
        catchThrowableOfType(CoreException::class.java) {
            sut.get(BrawlStarsId(16000000L))
        }
        brawlerInfoJpaRepository.save(
            aBrawlerInfoEntity()
                .withBrawlerBrawlStarsId(16000000L)
                .build(),
        )

        // when
        val result = sut.get(BrawlStarsId(16000000L))

        // then
        assertThat(result.document["brawlStarsId"]).isEqualTo(16000000)
    }
}

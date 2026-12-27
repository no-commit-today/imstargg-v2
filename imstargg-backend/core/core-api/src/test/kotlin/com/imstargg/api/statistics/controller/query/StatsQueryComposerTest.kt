package com.imstargg.api.statistics.controller.query

import com.imstargg.CoreApiContextTest
import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.statistics.controller.response.BrawlerEventResultStatsItemResponse
import com.imstargg.api.statistics.domain.StatsPatches
import com.imstargg.api.support.CacheNames
import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import com.imstargg.core.enums.BrawlerRarity
import com.imstargg.core.enums.BrawlerRole
import com.imstargg.core.enums.StatsTierRange
import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlerEntity
import com.imstargg.infrastructure.db.core.brawlstars.brawler.repository.BrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.patch.BrawlStarsPatchEntity
import com.imstargg.infrastructure.db.core.brawlstars.patch.repository.BrawlStarsPatchJpaRepository
import com.imstargg.infrastructure.db.core.statistics.BrawlerBattleResultStatsEntity
import com.imstargg.infrastructure.db.core.statistics.ResultCountEmbeddable
import com.imstargg.infrastructure.db.core.statistics.StatsCheckpointEntity
import com.imstargg.infrastructure.db.core.statistics.repository.BrawlerBattleResultStatsJpaRepository
import com.imstargg.infrastructure.db.core.statistics.repository.StatsCheckpointJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.cache.CacheManager
import java.time.Instant
import java.time.LocalDate

class StatsQueryComposerTest(
    private val sut: StatsQueryComposer,
    private val cleanUp: CleanUp,
    private val cacheManager: CacheManager,
    private val brawlerJpaRepository: BrawlerJpaRepository,
    private val brawlStarsPatchJpaRepository: BrawlStarsPatchJpaRepository,
    private val statsCheckpointJpaRepository: StatsCheckpointJpaRepository,
    private val resultStatsJpaRepository: BrawlerBattleResultStatsJpaRepository,
) : CoreApiContextTest() {
    private val tierRange = StatsTierRange.TROPHY_1000_PLUS
    private val patchDate = LocalDate.of(2026, 11, 11)

    @BeforeEach
    fun setUp() {
        cleanUp.all()
        clearCaches()
    }

    @AfterEach
    fun tearDown() {
        clearCaches()
    }

    @Test
    fun `선택할 수 없는 패치일이면 NOT_FOUND 다`() {
        // given - 패치는 있지만 체크포인트가 없어 선택할 수 없다
        brawlStarsPatchJpaRepository.save(BrawlStarsPatchEntity(patchDate, ""))
        val brawlerId = BrawlStarsId(16000000L)
        val calls =
            mapOf<String, () -> Unit>(
                "1인 승률" to { sut.getBrawlerResultStats(eventId = null, tierRange = tierRange, patchDate = patchDate) },
                "1인 순위" to {
                    sut.getBrawlerRankStats(eventId = BrawlStarsId(60000001L), tierRange = tierRange, patchDate = patchDate)
                },
                "이벤트별" to {
                    sut.getBrawlerEventResultStats(brawlerId = brawlerId, tierRange = tierRange, patchDate = patchDate)
                },
                "상대" to { sut.getEnemyResultStats(brawlerId = brawlerId, tierRange = tierRange, patchDate = patchDate) },
                "2인" to { sut.getBrawlerPairResultStats(brawlerId = brawlerId, tierRange = tierRange, patchDate = patchDate) },
                "3인" to { sut.getBrawlerTrioResultStats(brawlerId = brawlerId, tierRange = tierRange, patchDate = patchDate) },
            )

        calls.forEach { (name, call) ->
            // when
            val ex = catchThrowableOfType(CoreException::class.java) { call() }

            // then
            assertThat(ex).`as`(name).isNotNull()
            assertThat(ex.errorType).`as`(name).isEqualTo(ErrorType.NOT_FOUND)
        }
    }

    @Test
    fun `선택할 수 있는 패치일이면 그 패치의 통계를 준다`() {
        // given - 선택할 수 있는 패치 둘. 다른 패치의 줄(브롤러 16000001)은 섞이지 않는다.
        brawlerJpaRepository.save(
            BrawlerEntity(brawlStarsId = 16000000L, rarity = BrawlerRarity.EPIC, role = BrawlerRole.TANK),
        )
        val patch = saveSelectablePatch(patchDate)
        val otherPatch = saveSelectablePatch(LocalDate.of(2026, 10, 1))
        saveResult(patchId = patch.id!!, brawlerId = 16000000L)
        saveResult(patchId = otherPatch.id!!, brawlerId = 16000001L)

        // when
        val response = sut.getBrawlerResultStats(eventId = null, tierRange = tierRange, patchDate = patchDate)

        // then
        assertThat(response.items.map { it.brawler?.id }).containsExactly(16000000L)
    }

    @Test
    fun `이벤트별 승률은 고른 패치의 그 브롤러 줄만 이벤트 번호로 준다`() {
        // given
        val patch = saveSelectablePatch(patchDate)
        val otherPatch = saveSelectablePatch(LocalDate.of(2026, 10, 1))
        saveResult(patchId = patch.id!!, brawlerId = 16000000L, victoryCount = 150, defeatCount = 50)
        saveResult(patchId = patch.id!!, brawlerId = 16000001L, victoryCount = 300, defeatCount = 300)
        saveResult(patchId = otherPatch.id!!, brawlerId = 16000000L, victoryCount = 300, defeatCount = 300)

        // when
        val responses =
            sut.getBrawlerEventResultStats(
                brawlerId = BrawlStarsId(16000000L),
                tierRange = tierRange,
                patchDate = patchDate,
            )

        // then
        assertThat(responses).containsExactly(
            BrawlerEventResultStatsItemResponse(eventId = 15000000L, battleCount = 200L, winRate = 0.75),
        )
    }

    private fun saveSelectablePatch(patchDate: LocalDate): BrawlStarsPatchEntity {
        val patch = brawlStarsPatchJpaRepository.save(BrawlStarsPatchEntity(patchDate, ""))
        statsCheckpointJpaRepository.saveAll(
            StatsPatches.REQUIRED_STATS_TYPES.map {
                StatsCheckpointEntity(
                    statsType = it,
                    brawlStarsPatchId = patch.id!!,
                    lastReadBattleId = 1L,
                    appliedStartDate = patchDate,
                    appliedEndDate = null,
                    lastBattleAt = Instant.parse("2026-11-20T00:00:00Z"),
                    version = 0L,
                )
            },
        )
        return patch
    }

    private fun saveResult(
        patchId: Long,
        brawlerId: Long,
        victoryCount: Long = 3,
        defeatCount: Long = 3,
    ) {
        resultStatsJpaRepository.save(
            BrawlerBattleResultStatsEntity(
                brawlStarsPatchId = patchId,
                tierRange = tierRange,
                eventBrawlStarsId = 15000000L,
                brawlerBrawlStarsId = brawlerId,
                resultCount =
                    ResultCountEmbeddable.create(victoryCount = victoryCount, defeatCount = defeatCount, drawCount = 0),
                starPlayerCount = 1,
            ),
        )
    }

    private fun clearCaches() {
        cacheManager.getCache(CacheNames.STATISTICS)?.clear()
        cacheManager.getCache(CacheNames.BRAWLER)?.clear()
    }
}

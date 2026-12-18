package com.imstargg.api.statistics.implement

import com.imstargg.CoreApiContextTest
import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.core.enums.StatsTierRange
import com.imstargg.infrastructure.db.core.statistics.BrawlerBattleRankStatsEntity
import com.imstargg.infrastructure.db.core.statistics.repository.BrawlerBattleRankStatsJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test

class BattleRankStatsRepositoryTest(
    private val sut: BattleRankStatsRepository,
    private val rankStatsJpaRepository: BrawlerBattleRankStatsJpaRepository,
    private val cleanUp: CleanUp,
) : CoreApiContextTest() {
    private val tierRange = StatsTierRange.TROPHY_1000_PLUS
    private val patchId = 1L
    private val otherPatchId = 2L

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `findBrawlerRankStats - 다른 패치의 줄은 넣지 않는다`() {
        // given - 이 패치의 줄은 1위 200번, 3위 100번 → 평균 (1×200 + 3×100) ÷ 300. 다른 패치의 10위 1000번이 들어가면 값이 달라진다.
        val event = BrawlStarsId(200L)
        saveRank(patchId = patchId, eventId = event.value, brawlerId = 10L, rankCounts = listOf(200L, 0, 100, 0, 0, 0, 0, 0, 0, 0))
        saveRank(patchId = otherPatchId, eventId = event.value, brawlerId = 10L, rankCounts = listOf(0L, 0, 0, 0, 0, 0, 0, 0, 0, 1000))

        // when
        val result = sut.findBrawlerRankStats(eventId = event, tierRange = tierRange, patchId = patchId)

        // then
        val item = result.items.single()
        assertThat(item.brawlerId).isEqualTo(BrawlStarsId(10L))
        assertThat(item.totalBattleCount).isEqualTo(300L)
        assertThat(item.averageRank).isEqualTo(5.0 / 3)
    }

    private fun saveRank(
        patchId: Long,
        eventId: Long,
        brawlerId: Long,
        rankCounts: List<Long>,
    ) {
        rankStatsJpaRepository.save(
            BrawlerBattleRankStatsEntity(
                brawlStarsPatchId = patchId,
                tierRange = tierRange,
                eventBrawlStarsId = eventId,
                brawlerBrawlStarsId = brawlerId,
                rankCounts = rankCounts,
            ),
        )
    }
}

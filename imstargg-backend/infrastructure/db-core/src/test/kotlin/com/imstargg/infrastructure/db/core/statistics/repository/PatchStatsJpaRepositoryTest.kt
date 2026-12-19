package com.imstargg.infrastructure.db.core.statistics.repository

import com.imstargg.DbCoreContextTest
import com.imstargg.core.enums.StatsTierRange
import com.imstargg.infrastructure.db.core.statistics.BrawlerBattleBanStatsEntity
import com.imstargg.infrastructure.db.core.statistics.BrawlerBattleRankStatsEntity
import com.imstargg.infrastructure.db.core.statistics.BrawlerBattleResultStatsEntity
import com.imstargg.infrastructure.db.core.statistics.BrawlerEnemyBattleResultStatsEntity
import com.imstargg.infrastructure.db.core.statistics.BrawlerPairBattleResultStatsEntity
import com.imstargg.infrastructure.db.core.statistics.BrawlerTrioBattleResultStatsEntity
import com.imstargg.infrastructure.db.core.statistics.ResultCountEmbeddable
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import org.springframework.dao.DataIntegrityViolationException

class PatchStatsJpaRepositoryTest(
    private val resultRepository: BrawlerBattleResultStatsJpaRepository,
    private val rankRepository: BrawlerBattleRankStatsJpaRepository,
    private val enemyRepository: BrawlerEnemyBattleResultStatsJpaRepository,
    private val pairRepository: BrawlerPairBattleResultStatsJpaRepository,
    private val trioRepository: BrawlerTrioBattleResultStatsJpaRepository,
    private val banRepository: BrawlerBattleBanStatsJpaRepository,
) : DbCoreContextTest() {
    private val tierRange = StatsTierRange.TROPHY_1000_PLUS
    private val otherTierRange = StatsTierRange.entries.first { it != tierRange }
    private val rankedTierRange = StatsTierRange.RANKED_MYTHIC_PLUS

    @Test
    fun `1인 승률은 패치와 티어 구간이 같은 줄만 준다`() {
        // given
        resultRepository.saveAll(
            listOf(
                aResult(patchId = 1L, tierRange = tierRange, eventId = 100L, brawlerId = 10L),
                aResult(patchId = 2L, tierRange = tierRange, eventId = 100L, brawlerId = 11L),
                aResult(patchId = 1L, tierRange = otherTierRange, eventId = 100L, brawlerId = 12L),
            ),
        )

        // when
        val result = resultRepository.findAllByPatch(brawlStarsPatchId = 1L, tierRange = tierRange, eventBrawlStarsId = null)

        // then
        assertThat(result).extracting<Long> { it.brawlerBrawlStarsId }.containsExactly(10L)
        assertThat(result.single()).isEqualTo(
            BrawlerEventResultProjection(
                eventBrawlStarsId = 100L,
                brawlerBrawlStarsId = 10L,
                victoryCount = 3L,
                defeatCount = 2L,
                drawCount = 1L,
                starPlayerCount = 4L,
            ),
        )
    }

    @Test
    fun `1인 승률은 이벤트를 주지 않으면 모든 이벤트의 줄을 준다`() {
        // given
        resultRepository.saveAll(
            listOf(
                aResult(patchId = 1L, tierRange = tierRange, eventId = 100L, brawlerId = 10L),
                aResult(patchId = 1L, tierRange = tierRange, eventId = 200L, brawlerId = 10L),
            ),
        )

        // when
        val result = resultRepository.findAllByPatch(brawlStarsPatchId = 1L, tierRange = tierRange, eventBrawlStarsId = null)

        // then
        assertThat(result).extracting<Long> { it.eventBrawlStarsId }.containsExactlyInAnyOrder(100L, 200L)
    }

    @Test
    fun `1인 승률은 이벤트를 주면 그 이벤트의 줄만 준다`() {
        // given
        resultRepository.saveAll(
            listOf(
                aResult(patchId = 1L, tierRange = tierRange, eventId = 100L, brawlerId = 10L),
                aResult(patchId = 1L, tierRange = tierRange, eventId = 200L, brawlerId = 10L),
            ),
        )

        // when
        val result = resultRepository.findAllByPatch(brawlStarsPatchId = 1L, tierRange = tierRange, eventBrawlStarsId = 200L)

        // then
        assertThat(result).extracting<Long> { it.eventBrawlStarsId }.containsExactly(200L)
    }

    @Test
    fun `순위는 패치와 티어 구간과 이벤트가 같은 줄만 준다`() {
        // given
        rankRepository.saveAll(
            listOf(
                aRank(patchId = 1L, tierRange = tierRange, eventId = 100L, brawlerId = 10L),
                aRank(patchId = 2L, tierRange = tierRange, eventId = 100L, brawlerId = 11L),
                aRank(patchId = 1L, tierRange = otherTierRange, eventId = 100L, brawlerId = 12L),
                aRank(patchId = 1L, tierRange = tierRange, eventId = 200L, brawlerId = 13L),
            ),
        )

        // when
        val result =
            rankRepository.findAllByBrawlStarsPatchIdAndTierRangeAndEventBrawlStarsId(
                brawlStarsPatchId = 1L,
                tierRange = tierRange,
                eventBrawlStarsId = 100L,
            )

        // then
        assertThat(result).extracting<Long> { it.brawlerBrawlStarsId }.containsExactly(10L)
    }

    @Test
    fun `상대는 패치와 티어 구간이 같고 X 의 줄만 준다`() {
        // given
        enemyRepository.saveAll(
            listOf(
                anEnemy(patchId = 1L, tierRange = tierRange, brawlerId = 10L, enemyId = 20L),
                anEnemy(patchId = 1L, tierRange = tierRange, brawlerId = 10L, enemyId = 30L),
                anEnemy(patchId = 1L, tierRange = tierRange, brawlerId = 20L, enemyId = 10L),
                anEnemy(patchId = 2L, tierRange = tierRange, brawlerId = 10L, enemyId = 40L),
                anEnemy(patchId = 1L, tierRange = otherTierRange, brawlerId = 10L, enemyId = 50L),
            ),
        )

        // when
        val result =
            enemyRepository.findAllByBrawlStarsPatchIdAndTierRangeAndBrawlerBrawlStarsId(
                brawlStarsPatchId = 1L,
                tierRange = tierRange,
                brawlerBrawlStarsId = 10L,
            )

        // then
        assertThat(result).extracting<Long> { it.enemyBrawlerBrawlStarsId }.containsExactlyInAnyOrder(20L, 30L)
    }

    @Test
    fun `2인 조합은 패치와 티어 구간이 같고 X 기준 줄만 준다`() {
        // given
        pairRepository.saveAll(
            listOf(
                aPair(patchId = 1L, tierRange = tierRange, brawlerId = 10L, pairId = 20L),
                aPair(patchId = 1L, tierRange = tierRange, brawlerId = 10L, pairId = 30L),
                aPair(patchId = 1L, tierRange = tierRange, brawlerId = 20L, pairId = 10L),
                aPair(patchId = 2L, tierRange = tierRange, brawlerId = 10L, pairId = 40L),
                aPair(patchId = 1L, tierRange = otherTierRange, brawlerId = 10L, pairId = 50L),
            ),
        )

        // when
        val result =
            pairRepository.findAllByBrawlStarsPatchIdAndTierRangeAndBrawlerBrawlStarsId(
                brawlStarsPatchId = 1L,
                tierRange = tierRange,
                brawlerBrawlStarsId = 10L,
            )

        // then
        assertThat(result).extracting<Long> { it.pairBrawlerBrawlStarsId }.containsExactlyInAnyOrder(20L, 30L)
    }

    @Test
    fun `3인 조합은 패치와 티어 구간이 같고 X 기준 줄만 준다`() {
        // given
        trioRepository.saveAll(
            listOf(
                aTrio(patchId = 1L, tierRange = tierRange, brawlerId = 10L, pair1Id = 20L, pair2Id = 30L),
                aTrio(patchId = 1L, tierRange = tierRange, brawlerId = 10L, pair1Id = 20L, pair2Id = 40L),
                aTrio(patchId = 1L, tierRange = tierRange, brawlerId = 20L, pair1Id = 10L, pair2Id = 30L),
                aTrio(patchId = 2L, tierRange = tierRange, brawlerId = 10L, pair1Id = 20L, pair2Id = 50L),
                aTrio(patchId = 1L, tierRange = otherTierRange, brawlerId = 10L, pair1Id = 20L, pair2Id = 60L),
            ),
        )

        // when
        val result =
            trioRepository.findAllByBrawlStarsPatchIdAndTierRangeAndBrawlerBrawlStarsId(
                brawlStarsPatchId = 1L,
                tierRange = tierRange,
                brawlerBrawlStarsId = 10L,
            )

        // then
        assertThat(result).extracting<Long> { it.pairBrawler2BrawlStarsId }.containsExactlyInAnyOrder(30L, 40L)
    }

    @Test
    fun `밴 통계는 패치와 티어 구간이 같은 모든 이벤트의 줄을 준다`() {
        // given
        saveBans()

        // when
        val result = banRepository.findAllByBrawlStarsPatchIdAndTierRange(1L, rankedTierRange)

        // then
        assertThat(result.map { it.eventBrawlStarsId to it.brawlerBrawlStarsId })
            .containsExactlyInAnyOrder(100L to 10L, 200L to 10L)
    }

    @Test
    fun `밴 통계는 이벤트를 주면 그 이벤트의 줄만 준다`() {
        // given
        saveBans()

        // when
        val result =
            banRepository.findAllByBrawlStarsPatchIdAndTierRangeAndEventBrawlStarsId(
                brawlStarsPatchId = 1L,
                tierRange = rankedTierRange,
                eventBrawlStarsId = 200L,
            )

        // then
        assertThat(result.map { it.eventBrawlStarsId to it.brawlerBrawlStarsId }).containsExactly(200L to 10L)
    }

    @Test
    fun `밴 통계는 같은 키의 줄을 두 번 넣으면 실패한다`() {
        // when & then
        assertThatThrownBy {
            banRepository.saveAllAndFlush(
                listOf(
                    aBan(patchId = 1L, tierRange = rankedTierRange, eventId = 100L, brawlerId = 10L),
                    aBan(patchId = 1L, tierRange = rankedTierRange, eventId = 100L, brawlerId = 10L),
                ),
            )
        }.isInstanceOf(DataIntegrityViolationException::class.java)
    }

    private fun saveBans() {
        banRepository.saveAll(
            listOf(
                aBan(patchId = 1L, tierRange = rankedTierRange, eventId = 100L, brawlerId = 10L),
                aBan(patchId = 1L, tierRange = rankedTierRange, eventId = 200L, brawlerId = 10L),
                aBan(patchId = 2L, tierRange = rankedTierRange, eventId = 100L, brawlerId = 11L),
                aBan(patchId = 1L, tierRange = StatsTierRange.RANKED_MASTERS_PLUS, eventId = 100L, brawlerId = 12L),
            ),
        )
    }

    private fun aResult(
        patchId: Long,
        tierRange: StatsTierRange,
        eventId: Long,
        brawlerId: Long,
    ) = BrawlerBattleResultStatsEntity(
        brawlStarsPatchId = patchId,
        tierRange = tierRange,
        eventBrawlStarsId = eventId,
        brawlerBrawlStarsId = brawlerId,
        resultCount = ResultCountEmbeddable.create(victoryCount = 3L, defeatCount = 2L, drawCount = 1L),
        starPlayerCount = 4L,
    )

    private fun aRank(
        patchId: Long,
        tierRange: StatsTierRange,
        eventId: Long,
        brawlerId: Long,
    ) = BrawlerBattleRankStatsEntity(
        brawlStarsPatchId = patchId,
        tierRange = tierRange,
        eventBrawlStarsId = eventId,
        brawlerBrawlStarsId = brawlerId,
        rankCounts = List(BrawlerBattleRankStatsEntity.MAX_RANK) { 1L },
    )

    private fun anEnemy(
        patchId: Long,
        tierRange: StatsTierRange,
        brawlerId: Long,
        enemyId: Long,
    ) = BrawlerEnemyBattleResultStatsEntity(
        brawlStarsPatchId = patchId,
        tierRange = tierRange,
        brawlerBrawlStarsId = brawlerId,
        enemyBrawlerBrawlStarsId = enemyId,
        resultCount = ResultCountEmbeddable.create(victoryCount = 1L, defeatCount = 0L, drawCount = 0L),
    )

    private fun aPair(
        patchId: Long,
        tierRange: StatsTierRange,
        brawlerId: Long,
        pairId: Long,
    ) = BrawlerPairBattleResultStatsEntity(
        brawlStarsPatchId = patchId,
        tierRange = tierRange,
        brawlerBrawlStarsId = brawlerId,
        pairBrawlerBrawlStarsId = pairId,
        resultCount = ResultCountEmbeddable.create(victoryCount = 1L, defeatCount = 0L, drawCount = 0L),
    )

    private fun aTrio(
        patchId: Long,
        tierRange: StatsTierRange,
        brawlerId: Long,
        pair1Id: Long,
        pair2Id: Long,
    ) = BrawlerTrioBattleResultStatsEntity(
        brawlStarsPatchId = patchId,
        tierRange = tierRange,
        brawlerBrawlStarsId = brawlerId,
        pairBrawler1BrawlStarsId = pair1Id,
        pairBrawler2BrawlStarsId = pair2Id,
        resultCount = ResultCountEmbeddable.create(victoryCount = 1L, defeatCount = 0L, drawCount = 0L),
    )

    private fun aBan(
        patchId: Long,
        tierRange: StatsTierRange,
        eventId: Long,
        brawlerId: Long,
    ) = BrawlerBattleBanStatsEntity(
        brawlStarsPatchId = patchId,
        tierRange = tierRange,
        eventBrawlStarsId = eventId,
        brawlerBrawlStarsId = brawlerId,
        battleCount = 1L,
        totalCount = 2L,
    )
}

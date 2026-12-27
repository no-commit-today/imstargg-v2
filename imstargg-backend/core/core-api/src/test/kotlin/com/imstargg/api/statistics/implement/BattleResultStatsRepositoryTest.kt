package com.imstargg.api.statistics.implement

import com.imstargg.CoreApiContextTest
import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.core.enums.StatsTierRange
import com.imstargg.infrastructure.db.core.statistics.BrawlerBattleBanStatsEntity
import com.imstargg.infrastructure.db.core.statistics.BrawlerBattleResultStatsEntity
import com.imstargg.infrastructure.db.core.statistics.BrawlerEnemyBattleResultStatsEntity
import com.imstargg.infrastructure.db.core.statistics.BrawlerPairBattleResultStatsEntity
import com.imstargg.infrastructure.db.core.statistics.BrawlerTrioBattleResultStatsEntity
import com.imstargg.infrastructure.db.core.statistics.ResultCountEmbeddable
import com.imstargg.infrastructure.db.core.statistics.repository.BrawlerBattleBanStatsJpaRepository
import com.imstargg.infrastructure.db.core.statistics.repository.BrawlerBattleResultStatsJpaRepository
import com.imstargg.infrastructure.db.core.statistics.repository.BrawlerEnemyBattleResultStatsJpaRepository
import com.imstargg.infrastructure.db.core.statistics.repository.BrawlerPairBattleResultStatsJpaRepository
import com.imstargg.infrastructure.db.core.statistics.repository.BrawlerTrioBattleResultStatsJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test

class BattleResultStatsRepositoryTest(
    private val sut: BattleResultStatsRepository,
    private val resultStatsJpaRepository: BrawlerBattleResultStatsJpaRepository,
    private val pairStatsJpaRepository: BrawlerPairBattleResultStatsJpaRepository,
    private val enemyStatsJpaRepository: BrawlerEnemyBattleResultStatsJpaRepository,
    private val trioStatsJpaRepository: BrawlerTrioBattleResultStatsJpaRepository,
    private val banStatsJpaRepository: BrawlerBattleBanStatsJpaRepository,
    private val cleanUp: CleanUp,
) : CoreApiContextTest() {
    private val tierRange = StatsTierRange.TROPHY_1000_PLUS
    private val otherTierRange = StatsTierRange.entries.first { it != tierRange }
    private val ranked = StatsTierRange.RANKED_MYTHIC_PLUS
    private val patchId = 1L
    private val otherPatchId = 2L

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `findBrawlerResultStats - 게임 수 분모로 픽률 계산`() {
        // given
        val event = BrawlStarsId(100L)
        saveResult(patchId = patchId, eventId = event.value, brawlerId = 10L, victoryCount = 3, defeatCount = 3)

        // when
        val result = sut.findBrawlerResultStats(eventId = event, tierRange = tierRange, patchId = patchId)

        // then
        assertThat(result.totalBattleCount).isEqualTo(1)
        assertThat(result.items).hasSize(1)
        assertThat(result.items.first().brawlerId).isEqualTo(BrawlStarsId(10L))
    }

    @Test
    fun `findBrawlerResultStats - 다른 패치의 줄은 넣지 않는다`() {
        // given
        val event = BrawlStarsId(100L)
        saveResult(patchId = patchId, eventId = event.value, brawlerId = 10L, victoryCount = 3, defeatCount = 3)
        saveResult(patchId = otherPatchId, eventId = event.value, brawlerId = 11L, victoryCount = 300, defeatCount = 300)

        // when
        val result = sut.findBrawlerResultStats(eventId = event, tierRange = tierRange, patchId = patchId)

        // then
        assertThat(result.totalBattleCount).isEqualTo(1)
        assertThat(result.items.map { it.brawlerId }).containsExactly(BrawlStarsId(10L))
    }

    @Test
    fun `findBrawlerResultStats - 경쟁전 구간은 범위의 밴 줄로 밴률을 붙인다`() {
        saveResult(patchId = patchId, tierRange = ranked, eventId = 100L, brawlerId = 10L, victoryCount = 3, defeatCount = 3)
        saveResult(patchId = patchId, tierRange = ranked, eventId = 100L, brawlerId = 11L, victoryCount = 3, defeatCount = 3)
        saveBan(patchId = patchId, tierRange = ranked, eventId = 100L, brawlerId = 10L, battleCount = 1, totalCount = 2)
        saveBan(patchId = patchId, tierRange = ranked, eventId = 100L, brawlerId = 99L, battleCount = 1, totalCount = 4)

        val result = sut.findBrawlerResultStats(eventId = null, tierRange = ranked, patchId = patchId)

        assertThat(result.items.associate { it.brawlerId.value to it.banRate }).isEqualTo(mapOf(10L to 1.0, 11L to 0.0))
    }

    @Test
    fun `findBrawlerResultStats - 이벤트를 주면 그 이벤트의 밴 줄만, 다른 패치와 다른 구간의 밴 줄은 넣지 않는다`() {
        saveResult(patchId = patchId, tierRange = ranked, eventId = 100L, brawlerId = 10L, victoryCount = 3, defeatCount = 3)
        saveBan(patchId = patchId, tierRange = ranked, eventId = 100L, brawlerId = 10L, battleCount = 1, totalCount = 6)
        saveBan(patchId = patchId, tierRange = ranked, eventId = 200L, brawlerId = 99L, battleCount = 9, totalCount = 54)
        saveBan(patchId = otherPatchId, tierRange = ranked, eventId = 100L, brawlerId = 99L, battleCount = 9, totalCount = 54)
        saveBan(
            patchId = patchId,
            tierRange = StatsTierRange.RANKED_MASTERS_PLUS,
            eventId = 100L,
            brawlerId = 99L,
            battleCount = 9,
            totalCount = 54,
        )

        val result = sut.findBrawlerResultStats(eventId = BrawlStarsId(100L), tierRange = ranked, patchId = patchId)

        assertThat(result.items.single().banRate).isEqualTo(1.0)
    }

    @Test
    fun `findBrawlerResultStats - 경쟁전 구간에 밴 줄이 없으면 밴률이 null 이다`() {
        saveResult(patchId = patchId, tierRange = ranked, eventId = 100L, brawlerId = 10L, victoryCount = 3, defeatCount = 3)

        assertThat(
            sut
                .findBrawlerResultStats(eventId = null, tierRange = ranked, patchId = patchId)
                .items
                .single()
                .banRate,
        ).isNull()
    }

    @Test
    fun `findBrawlerResultStats - 트로피 구간은 밴 테이블을 읽지 않아 밴률이 null 이다`() {
        saveResult(patchId = patchId, tierRange = tierRange, eventId = 100L, brawlerId = 10L, victoryCount = 3, defeatCount = 3)
        saveBan(patchId = patchId, tierRange = tierRange, eventId = 100L, brawlerId = 10L, battleCount = 1, totalCount = 6)

        assertThat(
            sut
                .findBrawlerResultStats(eventId = null, tierRange = tierRange, patchId = patchId)
                .items
                .single()
                .banRate,
        ).isNull()
    }

    @Test
    fun `findBrawlerEventResultStats - 그 브롤러의 이벤트별 줄만 읽고 다른 브롤러와 패치와 구간의 줄은 넣지 않는다`() {
        // given
        saveResult(patchId = patchId, eventId = 100L, brawlerId = 10L, victoryCount = 150, defeatCount = 50)
        saveResult(patchId = patchId, eventId = 200L, brawlerId = 10L, victoryCount = 100, defeatCount = 300)
        saveResult(patchId = patchId, eventId = 300L, brawlerId = 11L, victoryCount = 300, defeatCount = 300)
        saveResult(patchId = otherPatchId, eventId = 400L, brawlerId = 10L, victoryCount = 300, defeatCount = 300)
        saveResult(
            patchId = patchId,
            eventId = 500L,
            brawlerId = 10L,
            victoryCount = 300,
            defeatCount = 300,
            tierRange = otherTierRange,
        )

        // when
        val result =
            sut.findBrawlerEventResultStats(
                brawlerId = BrawlStarsId(10L),
                tierRange = tierRange,
                patchId = patchId,
            )

        // then
        assertThat(result.items.map { Triple(it.eventId.value, it.battleCount, it.winRate) })
            .containsExactly(Triple(200L, 400L, 0.25), Triple(100L, 200L, 0.75))
    }

    @Test
    fun `findBrawlerPairResultStats - X 가 짝인 줄은 읽지 않고 분모는 X 줄 합 ÷ 2 다`() {
        // given - X(10) 의 줄 Σn = 30 + 30 + 40 = 100 → X 의 팀 50. (20, 10) 줄과 다른 티어 구간의 줄은 넣지 않는다.
        savePair(brawler = 10L, pairBrawler = 20L, victoryCount = 15, defeatCount = 15)
        savePair(brawler = 10L, pairBrawler = 30L, victoryCount = 15, defeatCount = 15)
        savePair(brawler = 10L, pairBrawler = 40L, victoryCount = 20, defeatCount = 20)
        savePair(brawler = 20L, pairBrawler = 10L, victoryCount = 500, defeatCount = 500)
        savePair(brawler = 10L, pairBrawler = 20L, victoryCount = 250, defeatCount = 250, tierRange = otherTierRange)

        // when
        val result =
            sut.findBrawlerPairResultStats(
                brawlerId = BrawlStarsId(10L),
                tierRange = tierRange,
                patchId = patchId,
            )

        // then
        assertThat(result.items.map { Triple(it.pairBrawlerId.value, it.battleCount, it.pickRate) })
            .containsExactlyInAnyOrder(
                Triple(20L, 30L, 0.6),
                Triple(30L, 30L, 0.6),
                Triple(40L, 40L, 0.8),
            )
        assertThat(result.items).allSatisfy { item ->
            assertThat(item.brawlerId).isEqualTo(BrawlStarsId(10L))
        }
    }

    @Test
    fun `findBrawlerTrioResultStats - X 가 짝인 줄은 읽지 않는다`() {
        // given
        saveTrio(brawler = 10L, pairBrawler1 = 20L, pairBrawler2 = 30L, victoryCount = 20, defeatCount = 20)
        saveTrio(brawler = 20L, pairBrawler1 = 10L, pairBrawler2 = 30L, victoryCount = 500, defeatCount = 500)

        // when
        val result =
            sut.findBrawlerTrioResultStats(
                brawlerId = BrawlStarsId(10L),
                tierRange = tierRange,
                patchId = patchId,
            )

        // then
        val item = result.items.single()
        assertThat(item.brawlerId).isEqualTo(BrawlStarsId(10L))
        assertThat(item.pairBrawlerIds).containsExactly(BrawlStarsId(20L), BrawlStarsId(30L))
        assertThat(item.battleCount).isEqualTo(40L)
        assertThat(item.pickRate).isEqualTo(1.0)
    }

    @Test
    fun `findBrawlerEnemyResultStats - 분모는 X 행의 합 ÷ 3`() {
        // given - X(10) 행 3개 각 총 30 → Σ 90 → X 게임 30. (20 → 10) 행은 X 기준 행이 아니라 분모에 넣지 않는다.
        listOf(20L, 30L, 40L).forEach { enemy ->
            saveEnemy(brawler = 10L, enemy = enemy, victoryCount = 15, defeatCount = 15)
        }
        saveEnemy(brawler = 20L, enemy = 10L, victoryCount = 15, defeatCount = 15)

        // when
        val result =
            sut.findBrawlerEnemyResultStats(
                brawlerId = BrawlStarsId(10L),
                tierRange = tierRange,
                patchId = patchId,
            )

        // then
        assertThat(result.items.map { it.enemyBrawlerId })
            .containsExactlyInAnyOrder(BrawlStarsId(20L), BrawlStarsId(30L), BrawlStarsId(40L))
        assertThat(result.items).allSatisfy { item ->
            assertThat(item.brawlerId).isEqualTo(BrawlStarsId(10L))
            assertThat(item.pickRate).isEqualTo(1.0)
        }
    }

    private fun saveResult(
        patchId: Long,
        eventId: Long,
        brawlerId: Long,
        victoryCount: Long,
        defeatCount: Long,
        tierRange: StatsTierRange = this.tierRange,
    ) {
        resultStatsJpaRepository.save(
            BrawlerBattleResultStatsEntity(
                brawlStarsPatchId = patchId,
                tierRange = tierRange,
                eventBrawlStarsId = eventId,
                brawlerBrawlStarsId = brawlerId,
                resultCount =
                    ResultCountEmbeddable.create(victoryCount = victoryCount, defeatCount = defeatCount, drawCount = 0),
                starPlayerCount = 1,
            ),
        )
    }

    private fun saveBan(
        patchId: Long,
        tierRange: StatsTierRange,
        eventId: Long,
        brawlerId: Long,
        battleCount: Long,
        totalCount: Long,
    ) {
        banStatsJpaRepository.save(
            BrawlerBattleBanStatsEntity(
                brawlStarsPatchId = patchId,
                tierRange = tierRange,
                eventBrawlStarsId = eventId,
                brawlerBrawlStarsId = brawlerId,
                battleCount = battleCount,
                totalCount = totalCount,
            ),
        )
    }

    private fun savePair(
        brawler: Long,
        pairBrawler: Long,
        victoryCount: Long,
        defeatCount: Long,
        tierRange: StatsTierRange = this.tierRange,
    ) {
        pairStatsJpaRepository.save(
            BrawlerPairBattleResultStatsEntity(
                brawlStarsPatchId = patchId,
                tierRange = tierRange,
                brawlerBrawlStarsId = brawler,
                pairBrawlerBrawlStarsId = pairBrawler,
                resultCount =
                    ResultCountEmbeddable.create(victoryCount = victoryCount, defeatCount = defeatCount, drawCount = 0),
            ),
        )
    }

    private fun saveTrio(
        brawler: Long,
        pairBrawler1: Long,
        pairBrawler2: Long,
        victoryCount: Long,
        defeatCount: Long,
    ) {
        trioStatsJpaRepository.save(
            BrawlerTrioBattleResultStatsEntity(
                brawlStarsPatchId = patchId,
                tierRange = tierRange,
                brawlerBrawlStarsId = brawler,
                pairBrawler1BrawlStarsId = pairBrawler1,
                pairBrawler2BrawlStarsId = pairBrawler2,
                resultCount =
                    ResultCountEmbeddable.create(victoryCount = victoryCount, defeatCount = defeatCount, drawCount = 0),
            ),
        )
    }

    private fun saveEnemy(
        brawler: Long,
        enemy: Long,
        victoryCount: Long,
        defeatCount: Long,
    ) {
        enemyStatsJpaRepository.save(
            BrawlerEnemyBattleResultStatsEntity(
                brawlStarsPatchId = patchId,
                tierRange = tierRange,
                brawlerBrawlStarsId = brawler,
                enemyBrawlerBrawlStarsId = enemy,
                resultCount =
                    ResultCountEmbeddable.create(victoryCount = victoryCount, defeatCount = defeatCount, drawCount = 0),
            ),
        )
    }
}

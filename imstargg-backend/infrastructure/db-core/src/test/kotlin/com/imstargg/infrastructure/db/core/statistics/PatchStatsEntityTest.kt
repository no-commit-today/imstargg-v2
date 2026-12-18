package com.imstargg.infrastructure.db.core.statistics

import com.imstargg.DbCoreContextTest
import com.imstargg.core.enums.StatsTierRange
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.transaction.annotation.Transactional

@Transactional
class PatchStatsEntityTest(
    private val entityManager: EntityManager,
) : DbCoreContextTest() {
    private val tierRange = StatsTierRange.TROPHY_1000_PLUS

    @Test
    fun `2인 조합은 브롤러와 짝이 같으면 만들 수 없다`() {
        // when & then
        assertThatThrownBy { aPair(brawlerBrawlStarsId = 10L, pairBrawlerBrawlStarsId = 10L) }
            .isInstanceOf(IllegalArgumentException::class.java)
    }

    @Test
    fun `2인 조합은 브롤러가 짝보다 커도 만들 수 있다`() {
        // when
        val sut = aPair(brawlerBrawlStarsId = 20L, pairBrawlerBrawlStarsId = 10L)

        // then
        assertThat(sut.brawlerBrawlStarsId).isEqualTo(20L)
        assertThat(sut.pairBrawlerBrawlStarsId).isEqualTo(10L)
    }

    @Test
    fun `3인 조합은 브롤러가 짝1 이나 짝2 와 같으면 만들 수 없다`() {
        // when & then
        assertThatThrownBy { aTrio(brawlerBrawlStarsId = 10L, pairBrawler1BrawlStarsId = 10L, pairBrawler2BrawlStarsId = 20L) }
            .isInstanceOf(IllegalArgumentException::class.java)
        assertThatThrownBy { aTrio(brawlerBrawlStarsId = 20L, pairBrawler1BrawlStarsId = 10L, pairBrawler2BrawlStarsId = 20L) }
            .isInstanceOf(IllegalArgumentException::class.java)
    }

    @Test
    fun `3인 조합은 짝1 이 짝2 보다 작지 않으면 만들 수 없다`() {
        // when & then
        assertThatThrownBy { aTrio(brawlerBrawlStarsId = 5L, pairBrawler1BrawlStarsId = 10L, pairBrawler2BrawlStarsId = 10L) }
            .isInstanceOf(IllegalArgumentException::class.java)
        assertThatThrownBy { aTrio(brawlerBrawlStarsId = 5L, pairBrawler1BrawlStarsId = 20L, pairBrawler2BrawlStarsId = 10L) }
            .isInstanceOf(IllegalArgumentException::class.java)
    }

    @Test
    fun `3인 조합은 브롤러가 짝보다 커도 만들 수 있다`() {
        // when
        val sut = aTrio(brawlerBrawlStarsId = 5L, pairBrawler1BrawlStarsId = 1L, pairBrawler2BrawlStarsId = 2L)

        // then
        assertThat(sut.brawlerBrawlStarsId).isEqualTo(5L)
        assertThat(sut.pairBrawler1BrawlStarsId).isEqualTo(1L)
        assertThat(sut.pairBrawler2BrawlStarsId).isEqualTo(2L)
    }

    @Test
    fun `상대는 자기 자신일 수 없다`() {
        // when & then
        assertThatThrownBy {
            BrawlerEnemyBattleResultStatsEntity(
                brawlStarsPatchId = 1L,
                tierRange = tierRange,
                brawlerBrawlStarsId = 10L,
                enemyBrawlerBrawlStarsId = 10L,
                resultCount = ResultCountEmbeddable.create(victoryCount = 1L, defeatCount = 0L, drawCount = 0L),
            )
        }.isInstanceOf(IllegalArgumentException::class.java)
    }

    @Test
    fun `1인 순위는 순위별 횟수가 10개가 아니면 만들 수 없다`() {
        // when & then
        assertThatThrownBy { aRank(listOf(1L, 2L, 3L)) }.isInstanceOf(IllegalArgumentException::class.java)
        assertThatThrownBy { aRank(List(11) { 1L }) }.isInstanceOf(IllegalArgumentException::class.java)
    }

    @Test
    fun `1인 순위의 합은 순위별 횟수의 합이다`() {
        // given
        val sut = aRank(listOf(3L, 2L, 0L, 0L, 0L, 0L, 0L, 0L, 0L, 1L))

        // when
        entityManager.persist(sut)
        entityManager.flush()
        entityManager.clear()
        val found = entityManager.find(BrawlerBattleRankStatsEntity::class.java, sut.id)

        // then
        assertThat(sut.totalCount).isEqualTo(6L)
        assertThat(found.totalCount).isEqualTo(6L)
        assertThat(found.rankCounts()).containsExactly(3L, 2L, 0L, 0L, 0L, 0L, 0L, 0L, 0L, 1L)
    }

    @Test
    fun `같은 키의 줄을 두 번 넣으면 실패한다`() {
        // given
        entityManager.persist(aResult())
        entityManager.flush()

        // when & then
        assertThatThrownBy {
            entityManager.persist(aResult())
            entityManager.flush()
        }.isInstanceOfAny(DataIntegrityViolationException::class.java, org.hibernate.exception.ConstraintViolationException::class.java)
    }

    @Test
    fun `밴 통계는 밴된 전투 수가 1 보다 작거나 슬롯 수보다 크면 만들 수 없다`() {
        // when & then
        assertThatThrownBy { aBan(battleCount = 0L, totalCount = 0L) }.isInstanceOf(IllegalArgumentException::class.java)
        assertThatThrownBy { aBan(battleCount = 3L, totalCount = 2L) }.isInstanceOf(IllegalArgumentException::class.java)
    }

    @Test
    fun `밴 통계는 두 팀이 같은 브롤러를 밴한 줄(전투 1, 슬롯 2)을 만들 수 있다`() {
        // when
        val sut = aBan(battleCount = 1L, totalCount = 2L)

        // then
        assertThat(sut.battleCount).isEqualTo(1L)
        assertThat(sut.totalCount).isEqualTo(2L)
    }

    private fun aBan(
        battleCount: Long,
        totalCount: Long,
    ) = BrawlerBattleBanStatsEntity(
        brawlStarsPatchId = 1L,
        tierRange = StatsTierRange.RANKED_MYTHIC_PLUS,
        eventBrawlStarsId = 100L,
        brawlerBrawlStarsId = 10L,
        battleCount = battleCount,
        totalCount = totalCount,
    )

    private fun aResult() =
        BrawlerBattleResultStatsEntity(
            brawlStarsPatchId = 1L,
            tierRange = tierRange,
            eventBrawlStarsId = 100L,
            brawlerBrawlStarsId = 10L,
            resultCount = ResultCountEmbeddable.create(victoryCount = 1L, defeatCount = 0L, drawCount = 0L),
            starPlayerCount = 0L,
        )

    private fun aRank(rankCounts: List<Long>) =
        BrawlerBattleRankStatsEntity(
            brawlStarsPatchId = 1L,
            tierRange = tierRange,
            eventBrawlStarsId = 100L,
            brawlerBrawlStarsId = 10L,
            rankCounts = rankCounts,
        )

    private fun aPair(
        brawlerBrawlStarsId: Long,
        pairBrawlerBrawlStarsId: Long,
    ) = BrawlerPairBattleResultStatsEntity(
        brawlStarsPatchId = 1L,
        tierRange = tierRange,
        brawlerBrawlStarsId = brawlerBrawlStarsId,
        pairBrawlerBrawlStarsId = pairBrawlerBrawlStarsId,
        resultCount = ResultCountEmbeddable.create(victoryCount = 1L, defeatCount = 0L, drawCount = 0L),
    )

    private fun aTrio(
        brawlerBrawlStarsId: Long,
        pairBrawler1BrawlStarsId: Long,
        pairBrawler2BrawlStarsId: Long,
    ) = BrawlerTrioBattleResultStatsEntity(
        brawlStarsPatchId = 1L,
        tierRange = tierRange,
        brawlerBrawlStarsId = brawlerBrawlStarsId,
        pairBrawler1BrawlStarsId = pairBrawler1BrawlStarsId,
        pairBrawler2BrawlStarsId = pairBrawler2BrawlStarsId,
        resultCount = ResultCountEmbeddable.create(victoryCount = 1L, defeatCount = 0L, drawCount = 0L),
    )
}

package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import com.imstargg.DbCoreContextTest
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionFullBattleEntity
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.Instant
import java.time.LocalDate

class CollectionFullBattleJpaRepositoryCustomTest(
    private val sut: CollectionFullBattleJpaRepository,
    private val entityManager: EntityManager,
) : DbCoreContextTest() {
    private val day = LocalDate.of(2026, 12, 13)
    private val nextDay = LocalDate.of(2026, 12, 14)

    @Test
    fun `날짜와 키가 모두 맞는 키만 준다`() {
        // given
        sut.saveAll(
            listOf(
                aFullBattle(battleKey = "a", battleAt = Instant.parse("2026-12-13T03:00:00Z")),
                aFullBattle(battleKey = "b", battleAt = Instant.parse("2026-12-13T04:00:00Z")),
                aFullBattle(battleKey = "c", battleAt = Instant.parse("2026-12-14T03:00:00Z")),
                aFullBattle(battleKey = "other", battleAt = Instant.parse("2026-12-13T05:00:00Z")),
            ),
        )
        sut.flush()
        entityManager.clear()

        // when
        val result = sut.findAllBattleKeys(listOf(day), listOf("a", "b", "c", "missing"))

        // then
        assertThat(result).containsExactlyInAnyOrder("a", "b")
        assertThat(sut.findAllBattleKeys(listOf(day, nextDay), listOf("a", "c"))).containsExactlyInAnyOrder("a", "c")
    }

    @Test
    fun `빈 입력은 빈 집합이다`() {
        // given
        sut.save(aFullBattle(battleKey = "a", battleAt = Instant.parse("2026-12-13T03:00:00Z")))
        sut.flush()

        // when & then
        assertThat(sut.findAllBattleKeys(emptyList(), listOf("a"))).isEmpty()
        assertThat(sut.findAllBattleKeys(listOf(day), emptyList())).isEmpty()
    }

    @Test
    fun `그날 나온 이벤트를 중복 없이 주고 종류가 없는 전투도 본다`() {
        // given
        val battleAt = Instant.parse("2026-12-13T03:00:00Z")
        sut.saveAll(
            listOf(
                aFullBattle(battleKey = "a", battleAt = battleAt),
                aFullBattle(battleKey = "b", battleAt = battleAt),
                aFullBattle(battleKey = "no-type", battleAt = battleAt, eventBrawlStarsId = 15000002L, type = null, eventMap = null),
                aFullBattle(battleKey = "friendly", battleAt = battleAt, eventBrawlStarsId = 15000003L, type = "friendly"),
                aFullBattle(battleKey = "next-day", battleAt = Instant.parse("2026-12-14T03:00:00Z"), eventBrawlStarsId = 15000004L),
            ),
        )
        sut.flush()

        // when
        val result = sut.findDistinctEvents(battleDate = day, excludedType = "friendly")

        // then
        assertThat(result).containsExactlyInAnyOrder(
            CollectionFullBattleEvent(eventBrawlStarsId = 15000001L, eventModeBrawlStarsId = 24L, eventMap = "map"),
            CollectionFullBattleEvent(eventBrawlStarsId = 15000002L, eventModeBrawlStarsId = 24L, eventMap = null),
        )
    }

    private fun aFullBattle(
        battleKey: String,
        battleAt: Instant,
        eventBrawlStarsId: Long = 15000001L,
        type: String? = "ranked",
        eventMap: String? = "map",
    ) = CollectionFullBattleEntity(
        battleKey = battleKey,
        battleAt = battleAt,
        eventBrawlStarsId = eventBrawlStarsId,
        eventModeBrawlStarsId = 24L,
        eventMode = "duels",
        eventMap = eventMap,
        mode = "duels",
        type = type,
        result = "victory",
        battleRank = null,
        duration = 95,
        trophyChange = 8,
        starPlayerBrawlStarsTag = null,
        levelBrawlStarsId = null,
        levelName = null,
        hasBrawlerList = false,
        playerBrawlStarsTag = "#AAA1",
    )
}

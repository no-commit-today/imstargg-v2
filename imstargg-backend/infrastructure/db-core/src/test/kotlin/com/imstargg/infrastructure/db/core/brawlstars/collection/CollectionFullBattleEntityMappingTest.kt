package com.imstargg.infrastructure.db.core.brawlstars.collection

import com.imstargg.DbCoreContextTest
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionFullBattleJpaRepository
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.Test
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Instant
import java.time.LocalDate

class CollectionFullBattleEntityMappingTest(
    private val repository: CollectionFullBattleJpaRepository,
    private val entityManager: EntityManager,
    private val jdbcTemplate: JdbcTemplate,
) : DbCoreContextTest() {
    @Test
    fun `없는 값은 NULL 로 저장된다`() {
        // given
        val battle =
            CollectionFullBattleEntity(
                battleKey = "full-1",
                battleAt = BATTLE_AT,
                eventBrawlStarsId = 0L,
                eventModeBrawlStarsId = 0L,
                eventMode = "unknown",
                eventMap = null,
                mode = null,
                type = null,
                result = null,
                battleRank = null,
                duration = null,
                trophyChange = null,
                starPlayerBrawlStarsTag = null,
                levelBrawlStarsId = null,
                levelName = null,
                hasBrawlerList = false,
                playerBrawlStarsTag = "#AAA1",
            )

        // when
        repository.save(battle)
        repository.flush()
        entityManager.clear()

        // then
        val found = repository.findById(battle.id!!).get()
        assertThat(found.eventMap).isNull()
        assertThat(found.mode).isNull()
        assertThat(found.type).isNull()
        assertThat(found.result).isNull()
        assertThat(found.battleRank).isNull()
        assertThat(found.duration).isNull()
        assertThat(found.trophyChange).isNull()
        assertThat(found.starPlayerBrawlStarsTag).isNull()
        assertThat(found.levelBrawlStarsId).isNull()
        assertThat(found.levelName).isNull()
        val nullColumns =
            jdbcTemplate.queryForObject(
                "select count(*) from collection_full_battle where event_map is null and mode is null and type is null " +
                    "and result is null and battle_rank is null and duration is null and trophy_change is null " +
                    "and star_player_brawlstars_tag is null and level_brawlstars_id is null and level_name is null",
                Int::class.java,
            )
        assertThat(nullColumns).isEqualTo(1)
    }

    @Test
    fun `값을 모두 준 헤더를 저장하고 읽는다`() {
        // given
        val battle = aFullBattle(battleKey = "full-2", levelBrawlStarsId = 3, levelName = "Hard", hasBrawlerList = true)

        // when
        repository.save(battle)
        repository.flush()
        entityManager.clear()

        // then
        val found = repository.findById(battle.id!!).get()
        assertThat(found.battleKey).isEqualTo("full-2")
        assertThat(found.battleAt).isEqualTo(BATTLE_AT)
        assertThat(found.eventBrawlStarsId).isEqualTo(15000001L)
        assertThat(found.eventModeBrawlStarsId).isEqualTo(24L)
        assertThat(found.eventMode).isEqualTo("duels")
        assertThat(found.eventMap).isEqualTo("map")
        assertThat(found.mode).isEqualTo("duels")
        assertThat(found.type).isEqualTo("ranked")
        assertThat(found.result).isEqualTo("victory")
        assertThat(found.battleRank).isNull()
        assertThat(found.duration).isEqualTo(95)
        assertThat(found.trophyChange).isEqualTo(8)
        assertThat(found.starPlayerBrawlStarsTag).isEqualTo("#AAA2")
        assertThat(found.levelBrawlStarsId).isEqualTo(3)
        assertThat(found.levelName).isEqualTo("Hard")
        assertThat(found.hasBrawlerList).isTrue()
        assertThat(found.playerBrawlStarsTag).isEqualTo("#AAA1")
        assertThat(found.createdAt).isNotNull()
        assertThat(found.updatedAt).isNotNull()
    }

    @Test
    fun `트로피 변화 0 과 없음이 갈린다`() {
        // given
        val zero = aFullBattle(battleKey = "zero", trophyChange = 0)
        val absent = aFullBattle(battleKey = "absent", trophyChange = null)

        // when
        repository.saveAll(listOf(zero, absent))
        repository.flush()
        entityManager.clear()

        // then
        assertThat(repository.findById(zero.id!!).get().trophyChange).isEqualTo(0)
        assertThat(repository.findById(absent.id!!).get().trophyChange).isNull()
    }

    @Test
    fun `헤더 여럿을 저장하면 ID 가 서로 다르다`() {
        // given
        val battles = (1..150).map { aFullBattle(battleKey = "full-$it") }

        // when
        repository.saveAll(battles)
        repository.flush()

        // then
        val ids = battles.map { it.id }
        assertThat(ids).doesNotContainNull()
        assertThat(ids.toSet()).hasSize(150)
        assertThat(jdbcTemplate.queryForObject("select count(*) from collection_full_battle", Int::class.java))
            .isEqualTo(150)
    }

    @Test
    fun `같은 날짜와 키의 헤더를 두 번 넣으면 실패한다`() {
        // given
        repository.save(aFullBattle(battleKey = "dup"))
        repository.flush()
        repository.save(aFullBattle(battleKey = "dup"))

        // when
        val thrown = catchThrowableOfType(DataIntegrityViolationException::class.java) { repository.flush() }

        // then
        assertThat(thrown).isNotNull()
    }

    @Test
    fun `전투 날짜는 전투 시각의 한국 날짜다`() {
        // given
        val battle = aFullBattle(battleKey = "kst", battleAt = Instant.parse("2026-12-12T15:30:00Z"))

        // when
        repository.save(battle)
        repository.flush()
        entityManager.clear()

        // then
        assertThat(battle.battleDate).isEqualTo(LocalDate.of(2026, 12, 13))
        assertThat(repository.findById(battle.id!!).get().battleDate).isEqualTo(LocalDate.of(2026, 12, 13))
    }

    private fun aFullBattle(
        battleKey: String,
        battleAt: Instant = BATTLE_AT,
        trophyChange: Int? = 8,
        levelBrawlStarsId: Int? = null,
        levelName: String? = null,
        hasBrawlerList: Boolean = false,
    ) = CollectionFullBattleEntity(
        battleKey = battleKey,
        battleAt = battleAt,
        eventBrawlStarsId = 15000001L,
        eventModeBrawlStarsId = 24L,
        eventMode = "duels",
        eventMap = "map",
        mode = "duels",
        type = "ranked",
        result = "victory",
        battleRank = null,
        duration = 95,
        trophyChange = trophyChange,
        starPlayerBrawlStarsTag = "#AAA2",
        levelBrawlStarsId = levelBrawlStarsId,
        levelName = levelName,
        hasBrawlerList = hasBrawlerList,
        playerBrawlStarsTag = "#AAA1",
    )

    companion object {
        private val BATTLE_AT: Instant = Instant.parse("2026-12-13T03:00:00Z")
    }
}

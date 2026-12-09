package com.imstargg.infrastructure.db.core.brawlstars.battle

import com.imstargg.DbCoreContextTest
import com.imstargg.infrastructure.db.core.test.fixture.BattleEntityFixture.Companion.aBattleEntity
import com.imstargg.infrastructure.db.core.test.fixture.BattleTeamPlayerEntityFixture.Companion.defaultBrawler
import com.imstargg.infrastructure.db.core.test.fixture.PlayerEntityFixture.Companion.aPlayerEntity
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.hibernate.HibernateException
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.ValueSource
import org.springframework.jdbc.core.JdbcTemplate

class BattleTeamPlayerEntityMappingTest(
    private val entityManager: EntityManager,
    private val jdbcTemplate: JdbcTemplate,
) : DbCoreContextTest() {
    private lateinit var battle: BattleEntity

    @BeforeEach
    fun setUp() {
        val player = aPlayerEntity().withBrawlStarsTag("#P1").build()
        entityManager.persist(player)
        battle = aBattleEntity().withPlayer(player).withBattleKey("battle-key-1").build()
        entityManager.persist(battle)
    }

    @Test
    fun `stats 와 밴 없이 저장한 팀원은 둘 다 null 로 읽힌다`() {
        val saved = persistTeamPlayer(stats = null, bannedBrawler = null)

        val found = entityManager.find(BattleTeamPlayerEntity::class.java, saved.id)

        assertThat(found.stats).isNull()
        assertThat(found.bannedBrawler).isNull()
        val nullColumns =
            jdbcTemplate.queryForObject(
                "select count(*) from battle_team_player where stats_kills is null and stats_deaths is null " +
                    "and stats_damage_dealt is null and stats_healing is null and stats_damage_taken is null " +
                    "and stats_mode_stat_type is null and stats_mode_stat_value is null " +
                    "and banned_brawler_brawlstars_id is null and banned_brawler_name is null",
                Int::class.java,
            )
        assertThat(nullColumns).isEqualTo(1)
    }

    @Test
    fun `stats 는 있고 modeStat 은 없는 팀원은 stats 가 읽히고 modeStat 은 null 이다`() {
        val stats = STATS.copy(modeStat = null)
        val saved = persistTeamPlayer(stats = stats, bannedBrawler = null)

        val found = entityManager.find(BattleTeamPlayerEntity::class.java, saved.id)

        assertThat(found.stats).isEqualTo(stats)
        assertThat(found.stats!!.modeStat).isNull()
        assertThat(found.bannedBrawler).isNull()
    }

    @Test
    fun `stats, modeStat, 밴이 모두 있는 팀원은 값이 그대로 읽힌다`() {
        val saved = persistTeamPlayer(stats = STATS, bannedBrawler = BANNED_BRAWLER)

        val found = entityManager.find(BattleTeamPlayerEntity::class.java, saved.id)

        assertThat(found.stats).isEqualTo(STATS)
        assertThat(found.bannedBrawler).isEqualTo(BANNED_BRAWLER)
    }

    @ParameterizedTest
    @ValueSource(
        strings = [
            "stats_kills = null",
            "stats_mode_stat_value = null",
            "banned_brawler_brawlstars_id = null",
            "stats_kills = null, stats_deaths = null, stats_damage_dealt = null, stats_healing = null, stats_damage_taken = null",
        ],
    )
    fun `묶음의 숫자 컬럼이 일부만 NULL 인 행을 읽으면 묶음을 만들지 못해 실패한다`(setNullColumns: String) {
        val saved = persistTeamPlayer(stats = STATS, bannedBrawler = BANNED_BRAWLER, clear = false)
        jdbcTemplate.update("update battle_team_player set $setNullColumns where battle_team_player_id = ?", saved.id)
        entityManager.clear()

        assertThatThrownBy { entityManager.find(BattleTeamPlayerEntity::class.java, saved.id) }
            .isInstanceOf(HibernateException::class.java)
    }

    private fun persistTeamPlayer(
        stats: BattleTeamPlayerStatsEmbeddable?,
        bannedBrawler: BattleTeamPlayerBannedBrawlerEmbeddable?,
        clear: Boolean = true,
    ): BattleTeamPlayerEntity {
        val teamPlayer =
            BattleTeamPlayerEntity(
                battle = battle,
                teamIdx = 0,
                playerIdx = 0,
                brawlStarsTag = "#P1",
                name = "플레이어1",
                brawler = defaultBrawler(),
                stats = stats,
                bannedBrawler = bannedBrawler,
            )
        entityManager.persist(teamPlayer)
        entityManager.flush()
        if (clear) entityManager.clear()
        return teamPlayer
    }

    companion object {
        private val STATS =
            BattleTeamPlayerStatsEmbeddable(
                kills = 3,
                deaths = 2,
                damageDealt = 25438,
                healing = 1200,
                damageTaken = 18021,
                modeStat = BattleTeamPlayerModeStatEmbeddable(type = "goals", value = 1),
            )
        private val BANNED_BRAWLER = BattleTeamPlayerBannedBrawlerEmbeddable(brawlStarsId = 16000022L, name = "TICK")
    }
}

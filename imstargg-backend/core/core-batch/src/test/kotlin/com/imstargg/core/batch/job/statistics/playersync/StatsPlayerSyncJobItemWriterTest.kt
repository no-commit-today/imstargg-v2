package com.imstargg.core.batch.job.statistics.playersync

import com.imstargg.CoreBatchContextTest
import com.imstargg.core.batch.domain.statistics.StatsBattle
import com.imstargg.core.batch.domain.statistics.StatsResultBattle
import com.imstargg.core.batch.domain.statistics.statsPlayer
import com.imstargg.core.batch.domain.statistics.statsResultBattle
import com.imstargg.core.batch.job.statistics.StatsBattleAssembler
import com.imstargg.core.batch.job.statistics.patch.PatchStatsTestSupport
import com.imstargg.core.enums.StatsPlayerStatus
import com.imstargg.infrastructure.db.core.statistics.battle.StatsResultBattleEntity
import com.imstargg.infrastructure.db.core.statistics.battle.repository.StatsPlayerJpaRepository
import com.imstargg.infrastructure.db.core.statistics.battle.repository.StatsRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.statistics.battle.repository.StatsResultBattleJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.StatsPlayerEntityFixture.Companion.aStatsPlayerEntity
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.batch.infrastructure.item.Chunk
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Instant

class StatsPlayerSyncJobItemWriterTest(
    private val statsPlayerJpaRepository: StatsPlayerJpaRepository,
    private val resultBattleJpaRepository: StatsResultBattleJpaRepository,
    rankBattleJpaRepository: StatsRankBattleJpaRepository,
    jdbcTemplate: JdbcTemplate,
    private val assembler: StatsBattleAssembler,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val support = PatchStatsTestSupport(jdbcTemplate, resultBattleJpaRepository, rankBattleJpaRepository)
    private val createdAt = Instant.parse("2026-11-10T00:00:00Z")
    private var assembleCount = 0
    private val sut =
        StatsPlayerSyncJobItemWriter<StatsResultBattleEntity>(statsPlayerJpaRepository) { battles ->
            assembleCount++
            assembler.assembleResult(battles)
        }

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `표시된 태그를 다시 만나도 새로 넣지 않고 상태를 유지한다`() {
        // given
        statsPlayerJpaRepository.save(
            aStatsPlayerEntity()
                .withBrawlStarsTag("#A")
                .withStatus(StatsPlayerStatus.BATTLE_LOG_UNAVAILABLE)
                .build(),
        )
        val battle = support.saveResultBattle(battleOf("k1", listOf("#A", "#B")), createdAt)

        // when
        sut.write(Chunk(headersOf(battle)))

        // then
        assertThat(statsPlayerJpaRepository.count()).isEqualTo(2)
        val statusByTag =
            statsPlayerJpaRepository
                .findAllByBrawlStarsTagIn(listOf("#A", "#B"))
                .associate { it.brawlStarsTag to it.status }
        assertThat(statusByTag["#A"]).isEqualTo(StatsPlayerStatus.BATTLE_LOG_UNAVAILABLE)
        assertThat(statusByTag["#B"]).isEqualTo(StatsPlayerStatus.ACTIVE)
    }

    @Test
    fun `팀원 행으로 저장된 전투의 태그도 등록한다`() {
        // given
        val tags = listOf("#AAA1", "#AAA2", "#AAA3", "#BBB1", "#BBB2", "#BBB3")
        val battle = support.saveResultBattle(battleOf("k1", tags), createdAt)

        // when
        sut.write(Chunk(headersOf(battle)))

        // then
        assertThat(registeredTags()).containsExactlyInAnyOrderElementsOf(tags)
    }

    @Test
    fun `문서 행과 팀원 행이 섞인 묶음의 태그를 모두 등록한다`() {
        // given
        val documentTags = listOf("#AAA1", "#AAA2", "#AAA3", "#BBB1", "#BBB2", "#BBB3")
        val rowTags = listOf("#CCC1", "#CCC2", "#CCC3", "#DDD1", "#DDD2", "#DDD3")
        val document = support.saveResultBattleAsDocument(battleOf("k1", documentTags), createdAt)
        val rows = support.saveResultBattle(battleOf("k2", rowTags), createdAt)

        // when
        sut.write(Chunk(headersOf(document, rows)))

        // then
        assertThat(registeredTags()).containsExactlyInAnyOrderElementsOf(documentTags + rowTags)
        assertThat(assembleCount).isEqualTo(1)
    }

    /** 태그를 셋씩 두 팀으로 나눈 결과 전투. 이름은 "alpha" + 태그 번호이고 브롤러 id 는 팀 안에서 다르다. */
    private fun battleOf(
        battleKey: String,
        tags: List<String>,
    ): StatsResultBattle {
        val players = tags.mapIndexed { i, tag -> statsPlayer(i + 1, name = "alpha${i + 1}", tag = tag) }
        return statsResultBattle(players.chunked(3), battleKey = battleKey)
    }

    /** 쓰는 쪽은 스텝의 읽기처럼 DB 에서 읽은 헤더 엔티티를 받는다. */
    private fun headersOf(vararg battles: StatsBattle): List<StatsResultBattleEntity> {
        val byId = resultBattleJpaRepository.findAllById(battles.map { it.id }).associateBy { it.id }
        return battles.map { byId.getValue(it.id) }
    }

    private fun registeredTags(): List<String> = statsPlayerJpaRepository.findAll().map { it.brawlStarsTag }
}

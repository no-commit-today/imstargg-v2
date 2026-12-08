package com.imstargg.batch.brawlstars.implement.collection

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.statistics.domain.StatsBattle
import com.imstargg.batch.statistics.domain.StatsRankBattle
import com.imstargg.batch.statistics.domain.StatsResultBattle
import com.imstargg.batch.statistics.domain.collectionPlayer
import com.imstargg.batch.statistics.domain.statsRankBattle
import com.imstargg.batch.statistics.domain.statsResultBattle
import com.imstargg.batch.statistics.implement.patch.PatchStatsTestSupport
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerRow
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerTable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionBattleTeamPlayerJdbcRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import io.mockk.spyk
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Instant

class CollectionBattlePlayerTagReaderTest(
    private val sut: CollectionBattlePlayerTagReader,
    private val resultBattleJpaRepository: CollectionResultBattleJpaRepository,
    private val rankBattleJpaRepository: CollectionRankBattleJpaRepository,
    private val teamPlayerRepository: CollectionBattleTeamPlayerJdbcRepository,
    jdbcTemplate: JdbcTemplate,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val support = PatchStatsTestSupport(jdbcTemplate, resultBattleJpaRepository, rankBattleJpaRepository)
    private val createdAt = Instant.parse("2026-11-10T00:00:00Z")

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `문서로 저장된 전투의 태그를 읽는다`() {
        val tags = listOf("#AAA1", "#AAA2", "#AAA3", "#BBB1", "#BBB2", "#BBB3")
        val battle = support.saveResultBattleAsDocument(resultBattleOf("k1", tags), createdAt)

        assertThat(sut.resultTagsOf(resultHeadersOf(battle))).containsExactlyInAnyOrderElementsOf(tags)
    }

    @Test
    fun `팀원 행으로 저장된 전투의 태그를 읽는다`() {
        val tags = listOf("#AAA1", "#AAA2", "#AAA3", "#BBB1", "#BBB2", "#BBB3")
        val battle = support.saveResultBattle(resultBattleOf("k1", tags), createdAt)

        assertThat(sut.resultTagsOf(resultHeadersOf(battle))).containsExactlyInAnyOrderElementsOf(tags)
    }

    @Test
    fun `문서 행과 팀원 행이 섞인 묶음의 태그를 모두 읽는다`() {
        val documentTags = listOf("#AAA1", "#AAA2", "#AAA3", "#BBB1", "#BBB2", "#BBB3")
        val rowTags = listOf("#CCC1", "#CCC2", "#CCC3", "#DDD1", "#DDD2", "#DDD3")
        val document = support.saveResultBattleAsDocument(resultBattleOf("k1", documentTags), createdAt)
        val rows = support.saveResultBattle(resultBattleOf("k2", rowTags), createdAt)

        assertThat(sut.resultTagsOf(resultHeadersOf(document, rows)))
            .containsExactlyInAnyOrderElementsOf(documentTags + rowTags)
    }

    @Test
    fun `랭크 전투도 문서와 팀원 행에서 태그를 읽는다`() {
        val documentTags = (1..6).map { "#DOC$it" }
        val rowTags = (1..6).map { "#ROW$it" }
        val document = support.saveRankBattleAsDocument(rankBattleOf("k1", documentTags), createdAt)
        val rows = support.saveRankBattle(rankBattleOf("k2", rowTags), createdAt)

        val headers = rankBattleJpaRepository.findAllById(listOf(document.id, rows.id))

        assertThat(sut.rankTagsOf(headers))
            .containsExactlyInAnyOrderElementsOf(documentTags + rowTags)
    }

    @Test
    fun `문서도 팀원 행도 없는 전투는 실패한다`() {
        val battle =
            support.saveResultBattleWithoutRows(
                resultBattleOf("k1", listOf("#A1", "#A2", "#A3", "#B1", "#B2", "#B3")),
                createdAt,
            )

        assertThatThrownBy { sut.resultTagsOf(resultHeadersOf(battle)) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("teams 문서도 팀원 행도 없는 전투입니다")
    }

    @Test
    fun `팀원 행으로만 저장된 전투는 날짜가 달라도 묶음당 한 번만 조회한다`() {
        val first =
            support.saveResultBattle(
                resultBattleOf("k1", tagsOf("A"), battleAt = Instant.parse("2026-11-08T03:00:00Z")),
                createdAt,
            )
        val second =
            support.saveResultBattle(
                resultBattleOf("k2", tagsOf("B"), battleAt = Instant.parse("2026-11-09T03:00:00Z")),
                createdAt,
            )
        val spied = spyk(teamPlayerRepository)
        val reader = CollectionBattlePlayerTagReader(spied)
        val headers = resultHeadersOf(first, second)

        val tags = reader.resultTagsOf(headers)

        assertThat(tags).containsExactlyInAnyOrderElementsOf(tagsOf("A") + tagsOf("B"))
        verify(exactly = 1) { spied.findAll(any(), any(), any(), any()) }
        verify(exactly = 1) {
            spied.findAll(
                table = CollectionBattleTeamPlayerTable.RESULT,
                battleDates = setOf(headers[0].battleDate, headers[1].battleDate),
                fromBattleId = minOf(first.id, second.id),
                toBattleId = maxOf(first.id, second.id),
            )
        }
        assertThat(headers[0].battleDate).isNotEqualTo(headers[1].battleDate)
    }

    @Test
    fun `문서로만 저장된 묶음은 팀원 행을 조회하지 않는다`() {
        val first = support.saveResultBattleAsDocument(resultBattleOf("k1", tagsOf("A")), createdAt)
        val second = support.saveResultBattleAsDocument(resultBattleOf("k2", tagsOf("B")), createdAt)
        val spied = spyk(teamPlayerRepository)
        val reader = CollectionBattlePlayerTagReader(spied)

        val tags = reader.resultTagsOf(resultHeadersOf(first, second))

        assertThat(tags).containsExactlyInAnyOrderElementsOf(tagsOf("A") + tagsOf("B"))
        verify(exactly = 0) { spied.findAll(any(), any(), any(), any()) }
    }

    @Test
    fun `묶음 안에서 문서도 팀원 행도 없는 전투는 그 전투의 번호와 테이블 이름으로 실패한다`() {
        val withRows = support.saveResultBattle(resultBattleOf("k1", tagsOf("A")), createdAt)
        val empty = support.saveResultBattleWithoutRows(resultBattleOf("k2", tagsOf("B")), createdAt)

        assertThatThrownBy { sut.resultTagsOf(resultHeadersOf(withRows, empty)) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("battleId=${empty.id}")
            .hasMessageContaining(CollectionBattleTeamPlayerTable.RESULT.tableName)
    }

    @Test
    fun `문서와 팀원 행이 모두 있는 전투는 문서의 태그만 읽는다`() {
        val documentTags = tagsOf("DOC")
        val battle = support.saveResultBattleAsDocument(resultBattleOf("k1", documentTags), createdAt)
        val header = resultHeadersOf(battle).single()
        teamPlayerRepository.saveAll(
            CollectionBattleTeamPlayerTable.RESULT,
            listOf(
                CollectionBattleTeamPlayerRow(
                    battleDate = header.battleDate,
                    battleId = battle.id,
                    teamIdx = 0,
                    playerIdx = 0,
                    brawlStarsTag = "#ROWONLY",
                    name = "row",
                    brawlerBrawlStarsId = 1L,
                    brawlerName = "SHELLY",
                    brawlerPower = 11,
                    brawlerTrophies = 500,
                    brawlerTrophyChange = 0,
                    stats = null,
                    bannedBrawler = null,
                ),
            ),
        )

        assertThat(sut.resultTagsOf(listOf(header))).containsExactlyInAnyOrderElementsOf(documentTags)
    }

    private fun tagsOf(prefix: String): List<String> = (1..6).map { "#$prefix$it" }

    private fun resultBattleOf(
        battleKey: String,
        tags: List<String>,
        battleAt: Instant = Instant.parse("2026-11-01T03:00:00Z"),
    ): StatsResultBattle {
        val players = tags.mapIndexed { i, tag -> collectionPlayer(i + 1, name = "alpha${i + 1}", tag = tag) }
        return statsResultBattle(players.chunked(3), battleKey = battleKey, battleAt = battleAt)
    }

    private fun rankBattleOf(
        battleKey: String,
        tags: List<String>,
    ): StatsRankBattle {
        val players = tags.mapIndexed { i, tag -> collectionPlayer(i + 1, name = "alpha${i + 1}", tag = tag) }
        return statsRankBattle(players.chunked(2), battleKey = battleKey)
    }

    private fun resultHeadersOf(vararg battles: StatsBattle): List<CollectionResultBattleEntity> {
        val byId = resultBattleJpaRepository.findAllById(battles.map { it.id }).associateBy { it.id }
        return battles.map { byId.getValue(it.id) }
    }
}

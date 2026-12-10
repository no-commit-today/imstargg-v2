package com.imstargg.batch.brawlstars.implement.collection

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.brawlstars.implement.collection.CollectionBattleTestSupport.TeamsStorage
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
import java.time.Instant

class CollectionBattlePlayerTagReaderTest(
    private val sut: CollectionBattlePlayerTagReader,
    private val resultBattleJpaRepository: CollectionResultBattleJpaRepository,
    private val rankBattleJpaRepository: CollectionRankBattleJpaRepository,
    private val teamPlayerRepository: CollectionBattleTeamPlayerJdbcRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val support = CollectionBattleTestSupport(resultBattleJpaRepository, rankBattleJpaRepository, teamPlayerRepository)

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `문서로 저장된 전투의 태그를 읽는다`() {
        val tags = listOf("#AAA1", "#AAA2", "#AAA3", "#BBB1", "#BBB2", "#BBB3")
        val battle = saveResultBattle("k1", tags, TeamsStorage.DOCUMENT)

        assertThat(sut.resultTagsOf(resultHeadersOf(battle))).containsExactlyInAnyOrderElementsOf(tags)
    }

    @Test
    fun `팀원 행으로 저장된 전투의 태그를 읽는다`() {
        val tags = listOf("#AAA1", "#AAA2", "#AAA3", "#BBB1", "#BBB2", "#BBB3")
        val battle = saveResultBattle("k1", tags, TeamsStorage.ROWS)

        assertThat(sut.resultTagsOf(resultHeadersOf(battle))).containsExactlyInAnyOrderElementsOf(tags)
    }

    @Test
    fun `문서 행과 팀원 행이 섞인 묶음의 태그를 모두 읽는다`() {
        val documentTags = listOf("#AAA1", "#AAA2", "#AAA3", "#BBB1", "#BBB2", "#BBB3")
        val rowTags = listOf("#CCC1", "#CCC2", "#CCC3", "#DDD1", "#DDD2", "#DDD3")
        val document = saveResultBattle("k1", documentTags, TeamsStorage.DOCUMENT)
        val rows = saveResultBattle("k2", rowTags, TeamsStorage.ROWS)

        assertThat(sut.resultTagsOf(resultHeadersOf(document, rows)))
            .containsExactlyInAnyOrderElementsOf(documentTags + rowTags)
    }

    @Test
    fun `랭크 전투도 문서와 팀원 행에서 태그를 읽는다`() {
        val documentTags = (1..6).map { "#DOC$it" }
        val rowTags = (1..6).map { "#ROW$it" }
        val document = support.saveRankBattle("k1", documentTags.chunked(2), TeamsStorage.DOCUMENT)
        val rows = support.saveRankBattle("k2", rowTags.chunked(2), TeamsStorage.ROWS)

        val headers = rankBattleJpaRepository.findAllById(listOf(document.id!!, rows.id!!))

        assertThat(sut.rankTagsOf(headers))
            .containsExactlyInAnyOrderElementsOf(documentTags + rowTags)
    }

    @Test
    fun `문서도 팀원 행도 없는 전투는 실패한다`() {
        val battle = saveResultBattle("k1", listOf("#A1", "#A2", "#A3", "#B1", "#B2", "#B3"), TeamsStorage.NONE)

        assertThatThrownBy { sut.resultTagsOf(resultHeadersOf(battle)) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("teams 문서도 팀원 행도 없는 전투입니다")
    }

    @Test
    fun `팀원 행으로만 저장된 전투는 날짜가 달라도 묶음당 한 번만 조회한다`() {
        val first = saveResultBattle("k1", tagsOf("A"), TeamsStorage.ROWS, battleAt = Instant.parse("2026-11-08T03:00:00Z"))
        val second = saveResultBattle("k2", tagsOf("B"), TeamsStorage.ROWS, battleAt = Instant.parse("2026-11-09T03:00:00Z"))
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
                fromBattleId = minOf(first.id!!, second.id!!),
                toBattleId = maxOf(first.id!!, second.id!!),
            )
        }
        assertThat(headers[0].battleDate).isNotEqualTo(headers[1].battleDate)
    }

    @Test
    fun `문서로만 저장된 묶음은 팀원 행을 조회하지 않는다`() {
        val first = saveResultBattle("k1", tagsOf("A"), TeamsStorage.DOCUMENT)
        val second = saveResultBattle("k2", tagsOf("B"), TeamsStorage.DOCUMENT)
        val spied = spyk(teamPlayerRepository)
        val reader = CollectionBattlePlayerTagReader(spied)

        val tags = reader.resultTagsOf(resultHeadersOf(first, second))

        assertThat(tags).containsExactlyInAnyOrderElementsOf(tagsOf("A") + tagsOf("B"))
        verify(exactly = 0) { spied.findAll(any(), any(), any(), any()) }
    }

    @Test
    fun `묶음 안에서 문서도 팀원 행도 없는 전투는 그 전투의 번호와 테이블 이름으로 실패한다`() {
        val withRows = saveResultBattle("k1", tagsOf("A"), TeamsStorage.ROWS)
        val empty = saveResultBattle("k2", tagsOf("B"), TeamsStorage.NONE)

        assertThatThrownBy { sut.resultTagsOf(resultHeadersOf(withRows, empty)) }
            .isInstanceOf(IllegalStateException::class.java)
            .hasMessageContaining("battleId=${empty.id}")
            .hasMessageContaining(CollectionBattleTeamPlayerTable.RESULT.tableName)
    }

    @Test
    fun `문서와 팀원 행이 모두 있는 전투는 문서의 태그만 읽는다`() {
        val documentTags = tagsOf("DOC")
        val battle = saveResultBattle("k1", documentTags, TeamsStorage.DOCUMENT)
        val header = resultHeadersOf(battle).single()
        teamPlayerRepository.saveAll(
            CollectionBattleTeamPlayerTable.RESULT,
            listOf(
                CollectionBattleTeamPlayerRow(
                    battleDate = header.battleDate,
                    battleId = battle.id!!,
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

    /** 3 대 3 결과 전투. */
    private fun saveResultBattle(
        battleKey: String,
        tags: List<String>,
        storage: TeamsStorage,
        battleAt: Instant = Instant.parse("2026-11-01T03:00:00Z"),
    ): CollectionResultBattleEntity = support.saveResultBattle(battleKey, tags.chunked(3), storage, battleAt)

    private fun resultHeadersOf(vararg battles: CollectionResultBattleEntity): List<CollectionResultBattleEntity> {
        val byId = resultBattleJpaRepository.findAllById(battles.map { it.id!! }).associateBy { it.id }
        return battles.map { byId.getValue(it.id) }
    }
}

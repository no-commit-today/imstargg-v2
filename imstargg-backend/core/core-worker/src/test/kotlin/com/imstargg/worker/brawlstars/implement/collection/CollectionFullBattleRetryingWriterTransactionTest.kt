package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.CoreWorkerContextTest
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionBattleTeamPlayerJdbcRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattle
import com.imstargg.worker.brawlstars.domain.collection.CollectionFullBattleTeamPlayer
import com.ninjasquad.springmockk.MockkSpyBean
import io.mockk.every
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.jdbc.core.JdbcTemplate
import java.time.Clock
import java.time.Duration
import java.time.Instant

/**
 * 재시도가 시도마다 새 트랜잭션에서 도는지를 실제 DB 로 고정한다. 재시도기에 `@Transactional` 이 붙으면 첫 시도의 실패가
 * 바깥 트랜잭션을 롤백 전용으로 만들고, 첫 시도가 넣은 헤더가 그 트랜잭션에 남아 두 번째 시도가 그 전투를 이미 있는 것으로 본다
 * — mock 만으로는 이를 잡지 못한다.
 *
 * 첫 시도의 실패는 헤더를 실제로 넣고 flush 한 뒤 팀원 줄 넣기에서 낸다. 실제 유니크 충돌(이미 있는 키 조회가 못 본 것처럼
 * 만들기)은 리포지토리가 JDK 프록시라 `@MockkSpyBean` 으로 감쌀 수 없어 쓰지 않는다.
 *
 * 메서드와 클래스에 `@Transactional` 을 두지 않는다. 두면 시도마다의 트랜잭션이 테스트의 트랜잭션에 합쳐진다.
 */
class CollectionFullBattleRetryingWriterTransactionTest(
    private val sut: CollectionFullBattleRetryingWriter,
    private val writer: CollectionFullBattleWriter,
    private val clock: Clock,
    private val jdbcTemplate: JdbcTemplate,
    private val cleanUp: CleanUp,
) : CoreWorkerContextTest() {
    @MockkSpyBean
    private lateinit var teamPlayerRepository: CollectionBattleTeamPlayerJdbcRepository

    private val recentBattleAt: Instant = clock.instant().minus(Duration.ofHours(1))

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `첫 시도가 넣은 헤더는 롤백되고 두 번째 시도가 새 트랜잭션에서 남은 전투만 넣는다`() {
        // given - X 는 먼저 커밋해 두고, 첫 시도는 Y 의 헤더를 넣고 flush 한 뒤 팀원 줄 넣기에서 유니크 충돌처럼 실패한다
        val battleX = aBattle(battleKey = "battle-x")
        val battleY = aBattle(battleKey = "battle-y")
        writer.write(listOf(battleX))
        every { teamPlayerRepository.saveAllFullBattleTeamPlayers(any()) } throws
            DataIntegrityViolationException("duplicate key") andThenAnswer { callOriginal() }

        // when
        val actual = sut.write(listOf(battleX, battleY))

        // then
        assertThat(actual).isEqualTo(CollectionFullBattleWriteResult(insertedCount = 1, retryCount = 1))
        assertThat(
            jdbcTemplate.queryForList(
                "select battle_key from collection_full_battle order by battle_key",
                String::class.java,
            ),
        ).containsExactly("battle-x", "battle-y")
        assertThat(countRows("select count(*) from collection_full_battle_team_player")).isEqualTo(2L * 6)
        assertThat(
            countRows(
                """
                select count(*)
                from collection_full_battle_team_player p
                where not exists (
                    select 1
                    from collection_full_battle h
                    where h.battle_date = p.battle_date and h.collection_full_battle_id = p.collection_full_battle_id
                )
                """.trimIndent(),
            ),
        ).isZero()
    }

    private fun countRows(sql: String): Long = jdbcTemplate.queryForObject(sql, Long::class.java)!!

    private fun aBattle(battleKey: String) =
        CollectionFullBattle(
            battleKey = battleKey,
            battleAt = recentBattleAt,
            eventBrawlStarsId = 15000001L,
            eventModeBrawlStarsId = 2L,
            eventMode = "gemGrab",
            eventMap = "Hard Rock Mine",
            mode = "gemGrab",
            type = "ranked",
            result = "victory",
            battleRank = null,
            duration = 120,
            trophyChange = 8,
            starPlayerBrawlStarsTag = "#A1",
            levelBrawlStarsId = null,
            levelName = null,
            hasBrawlerList = false,
            playerBrawlStarsTag = "#A1",
            teamPlayers = threeVsThree(),
        )

    private fun threeVsThree(): List<CollectionFullBattleTeamPlayer> =
        (0..1).flatMap { teamIdx ->
            (0..2).map { playerIdx ->
                CollectionFullBattleTeamPlayer(
                    teamIdx = teamIdx,
                    playerIdx = playerIdx,
                    brawlerIdx = 0,
                    brawlStarsTag = "#T${teamIdx}P$playerIdx",
                    name = "플레이어$teamIdx$playerIdx",
                    brawlerBrawlStarsId = 16000000L + teamIdx * 3 + playerIdx,
                    brawlerName = "브롤러",
                    brawlerPower = 11,
                    brawlerTrophies = 1500,
                    brawlerTrophyChange = null,
                    stats = null,
                    bannedBrawler = null,
                )
            }
        }
}

package com.imstargg.batch.brawlstars.implement.collection

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.brawlstars.implement.collection.CollectionBattleTestSupport.TeamsStorage
import com.imstargg.core.enums.CollectionPlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionBattleTeamPlayerJdbcRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionFullBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerEntityFixture.Companion.aCollectionPlayerEntity
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.extension.ExtendWith
import org.springframework.batch.infrastructure.item.Chunk
import org.springframework.batch.test.MetaDataInstanceFactory
import org.springframework.boot.test.system.CapturedOutput
import org.springframework.boot.test.system.OutputCaptureExtension
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.support.TransactionTemplate
import java.time.LocalDate

/**
 * 운영에서 쓰기는 청크 트랜잭션 안에서 돈다. 여기서는 [TransactionTemplate] 으로 그 트랜잭션을 흉내 내고,
 * 단언은 다른 트랜잭션에서 다시 읽은 값으로 한다(표시 켜기는 커밋 때 나간다).
 */
@ExtendWith(OutputCaptureExtension::class)
class CollectionPlayerSyncJobItemWriterTest(
    private val collectionPlayerJpaRepository: CollectionPlayerJpaRepository,
    private val resultBattleJpaRepository: CollectionResultBattleJpaRepository,
    rankBattleJpaRepository: CollectionRankBattleJpaRepository,
    teamPlayerRepository: CollectionBattleTeamPlayerJdbcRepository,
    fullBattleJpaRepository: CollectionFullBattleJpaRepository,
    private val tagReader: CollectionBattlePlayerTagReader,
    transactionManager: PlatformTransactionManager,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val support =
        CollectionBattleTestSupport(
            resultBattleJpaRepository = resultBattleJpaRepository,
            rankBattleJpaRepository = rankBattleJpaRepository,
            teamPlayerRepository = teamPlayerRepository,
            fullBattleJpaRepository = fullBattleJpaRepository,
        )
    private val transactionTemplate = TransactionTemplate(transactionManager)
    private var tagReadCount = 0

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `표시된 태그를 다시 만나도 새로 넣지 않고 상태를 유지한다`() {
        // given
        collectionPlayerJpaRepository.save(
            aCollectionPlayerEntity()
                .withBrawlStarsTag("#A")
                .withStatus(CollectionPlayerStatus.BATTLE_LOG_UNAVAILABLE)
                .build(),
        )
        val battle = support.saveResultBattle(battleKey = "k1", teams = listOf(listOf("#A", "#B")), storage = TeamsStorage.ROWS)

        // when
        writeInTransaction(writerOf(statsTarget = true), battle)

        // then
        assertThat(collectionPlayerJpaRepository.count()).isEqualTo(2)
        val statusByTag = playersByTag().mapValues { it.value.status }
        assertThat(statusByTag["#A"]).isEqualTo(CollectionPlayerStatus.BATTLE_LOG_UNAVAILABLE)
        assertThat(statusByTag["#B"]).isEqualTo(CollectionPlayerStatus.ACTIVE)
    }

    @Test
    fun `팀원 행으로 저장된 전투의 태그도 등록한다`() {
        val tags = listOf("#AAA1", "#AAA2", "#AAA3", "#BBB1", "#BBB2", "#BBB3")
        val battle = support.saveResultBattle(battleKey = "k1", teams = tags.chunked(3), storage = TeamsStorage.ROWS)

        writeInTransaction(writerOf(statsTarget = true), battle)

        assertThat(registeredTags()).containsExactlyInAnyOrderElementsOf(tags)
    }

    @Test
    fun `문서 행과 팀원 행이 섞인 묶음의 태그를 모두 등록한다`() {
        val documentTags = listOf("#AAA1", "#AAA2", "#AAA3", "#BBB1", "#BBB2", "#BBB3")
        val rowTags = listOf("#CCC1", "#CCC2", "#CCC3", "#DDD1", "#DDD2", "#DDD3")
        val document = support.saveResultBattle(battleKey = "k1", teams = documentTags.chunked(3), storage = TeamsStorage.DOCUMENT)
        val rows = support.saveResultBattle(battleKey = "k2", teams = rowTags.chunked(3), storage = TeamsStorage.ROWS)

        writeInTransaction(writerOf(statsTarget = true), document, rows)

        assertThat(registeredTags()).containsExactlyInAnyOrderElementsOf(documentTags + rowTags)
        assertThat(tagReadCount).isEqualTo(1)
    }

    @Test
    fun `없는 태그는 표시해서 넣는다`() {
        // given
        val battle = support.saveResultBattle(battleKey = "k1", teams = listOf(listOf("#A", "#B")), storage = TeamsStorage.ROWS)

        // when
        writeInTransaction(writerOf(statsTarget = true), battle)

        // then
        assertThat(playersByTag().mapValues { it.value.statsTarget }).isEqualTo(mapOf("#A" to true, "#B" to true))
    }

    @Test
    fun `있는데 표시가 꺼진 태그는 표시를 켠다`() {
        // given
        collectionPlayerJpaRepository.save(
            aCollectionPlayerEntity()
                .withBrawlStarsTag("#A")
                .withStatsTarget(false)
                .withStatus(CollectionPlayerStatus.BATTLE_LOG_UNAVAILABLE)
                .build(),
        )
        val battle = support.saveResultBattle(battleKey = "k1", teams = listOf(listOf("#A", "#B")), storage = TeamsStorage.ROWS)

        // when
        writeInTransaction(writerOf(statsTarget = true), battle)

        // then
        val a = playersByTag().getValue("#A")
        assertThat(a.statsTarget).isTrue()
        assertThat(a.status).isEqualTo(CollectionPlayerStatus.BATTLE_LOG_UNAVAILABLE)
        assertThat(collectionPlayerJpaRepository.count()).isEqualTo(2)
    }

    @Test
    fun `이미 표시된 태그는 건드리지 않는다`() {
        // given
        collectionPlayerJpaRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#A").withStatsTarget(true).build())
        val before = playersByTag().getValue("#A").updatedAt
        val battle = support.saveResultBattle(battleKey = "k1", teams = listOf(listOf("#A", "#B")), storage = TeamsStorage.ROWS)

        // when
        writeInTransaction(writerOf(statsTarget = true), battle)

        // then
        val a = playersByTag().getValue("#A")
        assertThat(a.statsTarget).isTrue()
        assertThat(a.updatedAt).isEqualTo(before)
    }

    @Test
    fun `같은 묶음을 두 번 써도 줄 수와 표시가 같다`() {
        // given
        collectionPlayerJpaRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#A").withStatsTarget(false).build())
        val battle = support.saveResultBattle(battleKey = "k1", teams = listOf(listOf("#A", "#B", "#C")), storage = TeamsStorage.ROWS)
        writeInTransaction(writerOf(statsTarget = true), battle)
        val first = playersByTag().mapValues { it.value.statsTarget }

        // when
        writeInTransaction(writerOf(statsTarget = true), battle)

        // then
        assertThat(first).isEqualTo(mapOf("#A" to true, "#B" to true, "#C" to true))
        assertThat(playersByTag().mapValues { it.value.statsTarget }).isEqualTo(first)
        assertThat(collectionPlayerJpaRepository.count()).isEqualTo(3)
    }

    @Test
    fun `표시 없이 넣는 쓰기는 없는 태그만 표시 없이 넣는다`() {
        // given
        collectionPlayerJpaRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#A").withStatsTarget(true).build())
        val battle = support.saveResultBattle(battleKey = "k1", teams = listOf(listOf("#A", "#B")), storage = TeamsStorage.ROWS)

        // when
        writeInTransaction(writerOf(statsTarget = false), battle)

        // then
        assertThat(playersByTag().mapValues { it.value.statsTarget }).isEqualTo(mapOf("#A" to true, "#B" to false))
    }

    @Test
    fun `표시 없이 넣는 쓰기는 있는 줄의 표시를 끄지도 켜지도 않는다`() {
        // given
        collectionPlayerJpaRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#A").withStatsTarget(true).build())
        collectionPlayerJpaRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#B").withStatsTarget(false).build())
        val before = playersByTag().mapValues { listOf(it.value.statsTarget, it.value.updatedAt) }
        val battle = support.saveResultBattle(battleKey = "k1", teams = listOf(listOf("#A", "#B")), storage = TeamsStorage.ROWS)

        // when
        writeInTransaction(writerOf(statsTarget = false), battle)

        // then
        assertThat(playersByTag().mapValues { listOf(it.value.statsTarget, it.value.updatedAt) }).isEqualTo(before)
    }

    @Test
    fun `요약에 읽은 태그와 넣은 수와 켠 수가 실린다`(output: CapturedOutput) {
        // given
        collectionPlayerJpaRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#B").withStatsTarget(false).build())
        collectionPlayerJpaRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#C").withStatsTarget(true).build())
        val battle = support.saveResultBattle(battleKey = "k1", teams = listOf(listOf("#A", "#B", "#C")), storage = TeamsStorage.ROWS)
        val sut = writerOf(statsTarget = true, date = LocalDate.of(2026, 11, 1))
        writeInTransaction(sut, battle)
        val jobExecution = MetaDataInstanceFactory.createJobExecution("summaryJob", 1L, 1L)
        val stepExecution = MetaDataInstanceFactory.createStepExecution(jobExecution, "summaryStep", 1L)

        // when
        sut.afterStep(stepExecution)

        // then
        val lines = output.lines().filter { it.contains("[summaryJob] 요약 step=summaryStep ") }
        assertThat(lines).hasSize(1)
        assertThat(lines.single()).containsPattern(
            """\[summaryJob] 요약 step=summaryStep date=2026-11-01 tags=3 inserted=1 marked=1 """ +
                """tagReadMs=\d+ existingReadMs=\d+ writeMs=\d+$""",
        )
    }

    private fun writerOf(
        statsTarget: Boolean,
        date: LocalDate = LocalDate.of(2026, 11, 1),
    ) = CollectionPlayerSyncJobItemWriter<CollectionResultBattleEntity>(
        collectionPlayerJpaRepository = collectionPlayerJpaRepository,
        tagsOf = { battles ->
            tagReadCount++
            tagReader.resultTagsOf(battles)
        },
        statsTarget = statsTarget,
        date = date,
    )

    private fun writeInTransaction(
        sut: CollectionPlayerSyncJobItemWriter<CollectionResultBattleEntity>,
        vararg battles: CollectionResultBattleEntity,
    ) {
        transactionTemplate.executeWithoutResult { sut.write(Chunk(headersOf(*battles))) }
    }

    private fun headersOf(vararg battles: CollectionResultBattleEntity): List<CollectionResultBattleEntity> {
        val byId = resultBattleJpaRepository.findAllById(battles.map { it.id!! }).associateBy { it.id }
        return battles.map { byId.getValue(it.id) }
    }

    private fun playersByTag(): Map<String, CollectionPlayerEntity> =
        collectionPlayerJpaRepository.findAll().associateBy { it.brawlStarsTag }

    private fun registeredTags(): List<String> = collectionPlayerJpaRepository.findAll().map { it.brawlStarsTag }
}

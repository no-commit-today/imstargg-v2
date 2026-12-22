package com.imstargg.batch.statistics.implement.percentile

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.statistics.domain.percentile.PlayerPercentileAccount
import com.imstargg.batch.support.transaction.JpaBatchTransactionRunner
import com.imstargg.core.enums.CollectionPlayerSnapshotResult
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueRow
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileValueJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.PlayerPercentileValueEntityFixture.Companion.aPlayerPercentileValueEntity
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.hibernate.Session
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.batch.infrastructure.support.transaction.ResourcelessTransactionManager
import org.springframework.transaction.support.TransactionTemplate
import java.time.Instant

class PlayerPercentileValueReaderTest(
    private val valueRepository: PlayerPercentileValueJpaRepository,
    private val transactionRunner: JpaBatchTransactionRunner,
    private val entityManager: EntityManager,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val baseAt = Instant.parse("2026-12-11T00:00:00Z")
    private val sut =
        PlayerPercentileValueReader(
            valueRepository = valueRepository,
            transactionRunner = transactionRunner,
            properties = PlayerPercentileProperties(recountPageSize = 5),
        )

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `시작 시각부터 받은 줄을 모두 한 번씩 준다`() {
        // given
        // 4~7번 줄은 받은 시각이 같고, 첫 쪽(5줄)의 경계가 그 사이에 든다. 넣는 차례는 읽는 차례와 거꾸로다
        (12L downTo 1L).forEach { id ->
            val receivedAt = if (id in 4L..7L) baseAt.plusSeconds(4) else baseAt.plusSeconds(id)
            saveValue(collectionPlayerId = id, receivedAt = receivedAt, trophies = id.toInt() * 100)
        }
        val accounts = mutableListOf<PlayerPercentileAccount>()

        // when
        val readCount = sut.read(from = baseAt) { accounts += it }

        // then
        assertThat(readCount).isEqualTo(12)
        assertThat(accounts.map { it.trophies }).containsExactlyElementsOf((1..12).map { it * 100 })
    }

    @Test
    fun `시작 시각보다 이른 줄은 주지 않는다`() {
        // given
        saveValue(collectionPlayerId = 1L, receivedAt = baseAt.minusSeconds(1), trophies = 100)
        saveValue(collectionPlayerId = 2L, receivedAt = baseAt, trophies = 200)
        saveValue(collectionPlayerId = 3L, receivedAt = baseAt.plusSeconds(1), trophies = 300)
        val accounts = mutableListOf<PlayerPercentileAccount>()

        // when
        val readCount = sut.read(from = baseAt) { accounts += it }

        // then
        assertThat(readCount).isEqualTo(2)
        assertThat(accounts.map { it.trophies }).containsExactly(200, 300)
    }

    @Test
    fun `값이 없는 줄은 0 과 빈 묶음으로 준다`() {
        // given
        valueRepository.save(
            PlayerPercentileValueEntity.from(
                PlayerPercentileValueRow(
                    collectionPlayerId = 1L,
                    receivedAt = baseAt,
                    result = CollectionPlayerSnapshotResult.NOT_FOUND,
                    trophies = null,
                    highestTrophies = null,
                    expLevel = null,
                    brawlerCount = null,
                    victories3vs3 = null,
                    victoriesSolo = null,
                    victoriesDuo = null,
                    rankedSeasonId = null,
                    rankedRank = null,
                    rankedElo = null,
                    highestSeasonRankedElo = null,
                    brawlerTrophies = null,
                ),
            ),
        )
        val accounts = mutableListOf<PlayerPercentileAccount>()

        // when
        sut.read(from = baseAt) { accounts += it }

        // then
        assertThat(accounts.single())
            .usingRecursiveComparison()
            .isEqualTo(
                PlayerPercentileAccount(
                    collectionPlayerId = 1L,
                    receivedAt = baseAt,
                    found = false,
                    trophies = 0,
                    highestTrophies = 0,
                    expLevel = 0,
                    brawlerCount = 0,
                    victories3vs3 = 0,
                    victoriesSolo = 0,
                    victoriesDuo = 0,
                    rankedSeasonId = 0,
                    rankedRank = 0,
                    rankedElo = 0,
                    highestSeasonRankedElo = 0,
                    trophiesByBrawlerId = emptyMap(),
                ),
            )
    }

    @Test
    fun `값이 있는 줄은 그대로 준다`() {
        // given
        valueRepository.save(
            aPlayerPercentileValueEntity()
                .withCollectionPlayerId(1L)
                .withReceivedAt(baseAt)
                .withBrawlerTrophies(mapOf(16000000L to 512, 16000001L to 0))
                .build(),
        )
        val accounts = mutableListOf<PlayerPercentileAccount>()

        // when
        sut.read(from = baseAt) { accounts += it }

        // then
        val account = accounts.single()
        assertThat(account)
            .usingRecursiveComparison()
            .isEqualTo(
                PlayerPercentileAccount(
                    collectionPlayerId = 1L,
                    receivedAt = baseAt,
                    found = true,
                    trophies = 54000,
                    highestTrophies = 60000,
                    expLevel = 300,
                    brawlerCount = 100,
                    victories3vs3 = 20000,
                    victoriesSolo = 3000,
                    victoriesDuo = 4000,
                    rankedSeasonId = 9,
                    rankedRank = 18,
                    rankedElo = 1800,
                    highestSeasonRankedElo = 1900,
                    trophiesByBrawlerId = mapOf(16000000L to 512, 16000001L to 0),
                ),
            )
        // 묶음의 키가 Long 이어야 세는 쪽이 브롤러 ID 로 찾는다
        assertThat(account.trophiesByBrawlerId[16000000L]).isEqualTo(512)
    }

    @Test
    fun `읽은 줄이 영속성 컨텍스트에 쌓이지 않는다`() {
        // given
        (1L..7L).forEach { saveValue(collectionPlayerId = it, receivedAt = baseAt.plusSeconds(it), trophies = 100) }
        // 스텝은 트랜잭션 매니저 없이(ResourcelessTransactionManager) 돌고, 그동안 영속성 컨텍스트 하나가 열려 있다
        val step = TransactionTemplate(ResourcelessTransactionManager())

        // when
        val (readCount, stepEntityCount) =
            step.execute {
                val readCount = sut.read(from = baseAt) {}
                readCount to entityManager.unwrap(Session::class.java).statistics.entityCount
            }

        // then
        assertThat(readCount).isEqualTo(7)
        assertThat(stepEntityCount).isZero()
    }

    private fun saveValue(
        collectionPlayerId: Long,
        receivedAt: Instant,
        trophies: Int,
    ) {
        val row =
            aPlayerPercentileValueEntity()
                .withCollectionPlayerId(collectionPlayerId)
                .withReceivedAt(receivedAt)
                .buildRow()
                .copy(trophies = trophies)
        valueRepository.save(PlayerPercentileValueEntity.from(row))
    }
}

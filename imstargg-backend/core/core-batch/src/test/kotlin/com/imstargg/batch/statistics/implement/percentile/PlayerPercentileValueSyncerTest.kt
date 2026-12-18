package com.imstargg.batch.statistics.implement.percentile

import ch.qos.logback.classic.Level
import ch.qos.logback.classic.Logger
import ch.qos.logback.classic.spi.ILoggingEvent
import ch.qos.logback.core.read.ListAppender
import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.support.transaction.JpaBatchTransactionRunner
import com.imstargg.core.enums.CollectionPlayerSnapshotResult
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotBrawler
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotProfileEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerSnapshotJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileCheckpointEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileCheckpointJpaRepository
import com.imstargg.infrastructure.db.core.statistics.percentile.repository.PlayerPercentileValueJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerEntityFixture.Companion.aCollectionPlayerEntity
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerSnapshotEntityFixture.Companion.aBrawler
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerSnapshotEntityFixture.Companion.aCollectionPlayerSnapshotEntity
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerSnapshotEntityFixture.Companion.aProfile
import com.imstargg.infrastructure.db.core.test.fixture.PlayerPercentileValueEntityFixture.Companion.aPlayerPercentileValueEntity
import io.mockk.every
import io.mockk.mockk
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.hibernate.Session
import org.hibernate.engine.spi.EntityKey
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.slf4j.LoggerFactory
import org.springframework.batch.infrastructure.support.transaction.ResourcelessTransactionManager
import org.springframework.dao.InvalidDataAccessApiUsageException
import org.springframework.jdbc.core.JdbcTemplate
import org.springframework.orm.ObjectOptimisticLockingFailureException
import org.springframework.transaction.support.TransactionTemplate
import java.time.Duration
import java.time.Instant

class PlayerPercentileValueSyncerTest(
    private val sut: PlayerPercentileValueSyncer,
    private val snapshotRepository: CollectionPlayerSnapshotJpaRepository,
    private val collectionPlayerRepository: CollectionPlayerJpaRepository,
    private val valueRepository: PlayerPercentileValueJpaRepository,
    private val checkpointRepository: PlayerPercentileCheckpointJpaRepository,
    private val transactionRunner: JpaBatchTransactionRunner,
    private val entityManager: EntityManager,
    private val jdbcTemplate: JdbcTemplate,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val baseAt = Instant.parse("2026-12-11T00:00:00Z")

    // 옮기기의 로거는 테스트 JVM 전체가 함께 쓰므로 테스트마다 붙이고 떼어 낸다.
    // 깨진 묶음 테스트의 error 줄과 스택이 테스트 출력에 찍히지 않게 그동안 위 로거로 넘기지 않는다
    private val syncerLogger = LoggerFactory.getLogger(PlayerPercentileValueSyncer::class.java) as Logger
    private val logAppender = ListAppender<ILoggingEvent>()
    private var previousAdditive = true

    @BeforeEach
    fun setUp() {
        previousAdditive = syncerLogger.isAdditive
        syncerLogger.isAdditive = false
        logAppender.start()
        syncerLogger.addAppender(logAppender)
    }

    @AfterEach
    fun tearDown() {
        syncerLogger.detachAppender(logAppender)
        syncerLogger.isAdditive = previousAdditive
        cleanUp.all()
    }

    @Test
    fun `지점이 없으면 처음부터 모두 옮긴다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = Instant.parse("2020-01-01T00:00:00Z"))
        saveSnapshot(collectionPlayerId = 2L, receivedAt = at(0))

        // when
        val result = sut.sync(syncFrom = null, overwrite = false)

        // then
        assertThat(valueRepository.findAll().map { it.collectionPlayerId }).containsExactlyInAnyOrder(1L, 2L)
        assertThat(result.readCount).isEqualTo(2)
        assertThat(result.insertedCount).isEqualTo(2)
        assertThat(result.previousSyncedReceivedAt).isNull()
        assertThat(result.syncedReceivedAt).isEqualTo(at(0))
        assertThat(checkpoint().syncedReceivedAt).isEqualTo(at(0))
    }

    @Test
    fun `지점 뒤에 받은 줄만 넣거나 고친다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        saveSnapshot(collectionPlayerId = 2L, receivedAt = at(60))
        sut.sync(syncFrom = null, overwrite = false)
        receiveAgain(collectionPlayerId = 1L, receivedAt = at(120), trophies = 60000)
        saveSnapshot(collectionPlayerId = 3L, receivedAt = at(120))
        // 지점에서 여유보다 앞에 받은 줄은 읽지 않는다
        saveSnapshot(collectionPlayerId = 4L, receivedAt = at(-24 * 60))

        // when
        val result = sut.sync(syncFrom = null, overwrite = false)

        // then
        assertThat(valueRepository.findAll().map { it.collectionPlayerId }).containsExactlyInAnyOrder(1L, 2L, 3L)
        assertThat(value(1L).trophies).isEqualTo(60000)
        assertThat(value(1L).receivedAt).isEqualTo(at(120))
        assertThat(result.readCount).isEqualTo(3)
        assertThat(result.insertedCount).isEqualTo(1)
        assertThat(result.updatedCount).isEqualTo(1)
        assertThat(result.skippedCount).isEqualTo(1)
    }

    @Test
    fun `여유 안의 줄을 다시 읽어도 결과가 같다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(-5))
        saveSnapshot(collectionPlayerId = 2L, receivedAt = at(0))
        val first = sut.sync(syncFrom = null, overwrite = false)
        val rowsAfterFirst = valueRepository.findAllRowsAfter(receivedAt = Instant.EPOCH, collectionPlayerId = 0L, limit = 100L)

        // when
        val second = sut.sync(syncFrom = null, overwrite = false)

        // then
        assertThat(valueRepository.findAllRowsAfter(receivedAt = Instant.EPOCH, collectionPlayerId = 0L, limit = 100L))
            .isEqualTo(rowsAfterFirst)
        assertThat(first.insertedCount).isEqualTo(2)
        assertThat(second.readCount).isEqualTo(2)
        assertThat(second.skippedCount).isEqualTo(2)
        assertThat(second.insertedCount).isZero()
        assertThat(second.updatedCount).isZero()
    }

    @Test
    fun `받은 시각이 같거나 늦은 줄은 덮지 않는다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        saveSnapshot(collectionPlayerId = 2L, receivedAt = at(0))
        saveValue(collectionPlayerId = 1L, receivedAt = at(0), trophies = 1)
        saveValue(collectionPlayerId = 2L, receivedAt = at(60), trophies = 2)

        // when
        val result = sut.sync(syncFrom = null, overwrite = false)

        // then
        assertThat(value(1L).trophies).isEqualTo(1)
        assertThat(value(2L).trophies).isEqualTo(2)
        assertThat(value(2L).receivedAt).isEqualTo(at(60))
        assertThat(result.skippedCount).isEqualTo(2)
        assertThat(result.updatedCount).isZero()
    }

    @Test
    fun `덮어쓰기로 되돌려 옮기면 받은 시각이 같은 줄을 고친다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        sut.sync(syncFrom = null, overwrite = false)
        twistValue(collectionPlayerId = 1L, trophies = 1)

        // when
        val result = sut.sync(syncFrom = Instant.EPOCH, overwrite = true)

        // then
        assertThat(value(1L).trophies).isEqualTo(aProfile().trophies)
        assertThat(result.updatedCount).isEqualTo(1)
    }

    @Test
    fun `덮어쓰기여도 받은 시각이 더 늦은 줄은 덮지 않는다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        saveValue(collectionPlayerId = 1L, receivedAt = at(60), trophies = 1)

        // when
        val result = sut.sync(syncFrom = Instant.EPOCH, overwrite = true)

        // then
        assertThat(value(1L).trophies).isEqualTo(1)
        assertThat(value(1L).receivedAt).isEqualTo(at(60))
        assertThat(result.skippedCount).isEqualTo(1)
    }

    @Test
    fun `여러 번 건너뛴 뒤에도 그 사이의 줄을 모두 옮긴다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        sut.sync(syncFrom = null, overwrite = false)
        // 세 시간 동안 잡이 돌지 않았다
        saveSnapshot(collectionPlayerId = 2L, receivedAt = at(60))
        saveSnapshot(collectionPlayerId = 3L, receivedAt = at(120))
        saveSnapshot(collectionPlayerId = 4L, receivedAt = at(180))

        // when
        val result = sut.sync(syncFrom = null, overwrite = false)

        // then
        assertThat(valueRepository.findAll().map { it.collectionPlayerId }).containsExactlyInAnyOrder(1L, 2L, 3L, 4L)
        assertThat(result.insertedCount).isEqualTo(3)
        assertThat(result.syncedReceivedAt).isEqualTo(at(180))
    }

    @Test
    fun `경계 앞뒤에 두 번 받아진 태그는 마지막 것이 남는다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(-5), profile = aProfile().copy(trophies = 100))
        saveSnapshot(collectionPlayerId = 2L, receivedAt = at(0))
        sut.sync(syncFrom = null, overwrite = false)
        receiveAgain(collectionPlayerId = 1L, receivedAt = at(5), trophies = 200)

        // when
        sut.sync(syncFrom = null, overwrite = false)

        // then
        assertThat(valueRepository.count()).isEqualTo(2)
        assertThat(value(1L).trophies).isEqualTo(200)
        assertThat(value(1L).receivedAt).isEqualTo(at(5))
    }

    @Test
    fun `없는 태그로 바뀐 스냅샷을 옮기면 결과가 바뀐다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        sut.sync(syncFrom = null, overwrite = false)
        markNotFound(collectionPlayerId = 1L, receivedAt = at(60))

        // when
        val result = sut.sync(syncFrom = null, overwrite = false)

        // then
        assertThat(value(1L).result).isEqualTo(CollectionPlayerSnapshotResult.NOT_FOUND)
        assertThat(value(1L).receivedAt).isEqualTo(at(60))
        assertThat(value(1L).trophies).isEqualTo(aProfile().trophies)
        assertThat(result.updatedCount).isEqualTo(1)
        assertThat(result.notFoundCount).isEqualTo(1)
    }

    @Test
    fun `묶음을 해석하지 못하면 던지고 지점이 나아가지 않는다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        sut.sync(syncFrom = null, overwrite = false)
        saveSnapshot(collectionPlayerId = 2L, receivedAt = at(60))
        breakBrawlers(collectionPlayerId = 2L)

        // when, then
        assertThatThrownBy { sut.sync(syncFrom = null, overwrite = false) }
            .isInstanceOf(InvalidDataAccessApiUsageException::class.java)
            .hasMessageContaining("CollectionPlayerSnapshotBrawler")
        assertThat(checkpoint().syncedReceivedAt).isEqualTo(at(0))
        assertThat(checkpoint().runCount).isEqualTo(1)
        assertThat(valueRepository.existsById(2L)).isFalse()
    }

    @Test
    fun `묶음을 해석하지 못하면 그 쪽의 시작 키와 쪽 크기를 남긴다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = baseAt.plusSeconds(1))
        saveSnapshot(collectionPlayerId = 2L, receivedAt = baseAt.plusSeconds(2))
        saveSnapshot(collectionPlayerId = 3L, receivedAt = baseAt.plusSeconds(3))
        breakBrawlers(collectionPlayerId = 3L)
        val pagedSut = syncer(properties = PlayerPercentileProperties(syncPageSize = 2))

        // when
        assertThatThrownBy { pagedSut.sync(syncFrom = null, overwrite = false) }
            .isInstanceOf(InvalidDataAccessApiUsageException::class.java)

        // then
        val errors = logAppender.list.filter { it.level == Level.ERROR }.map { it.formattedMessage }
        assertThat(errors).singleElement().asString().contains(
            "receivedAt=2026-12-11T00:00:02Z",
            "collectionPlayerId=2",
            "pageSize=2",
        )
        assertThat(valueRepository.findAll().map { it.collectionPlayerId }).containsExactlyInAnyOrder(1L, 2L)
    }

    @Test
    fun `옮긴 줄이 없어도 체크포인트의 줄은 바뀐다`() {
        // given
        sut.sync(syncFrom = null, overwrite = false)
        val before = checkpoint()

        // when
        val result = sut.sync(syncFrom = null, overwrite = false)

        // then
        val after = checkpoint()
        assertThat(result.readCount).isZero()
        assertThat(result.syncedReceivedAt).isNull()
        assertThat(after.syncedReceivedAt).isNull()
        assertThat(after.runCount).isEqualTo(before.runCount + 1)
        assertThat(after.version).isGreaterThan(before.version)
    }

    @Test
    fun `그 사이 다른 실행이 체크포인트를 올렸으면 실패한다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        sut.sync(syncFrom = null, overwrite = false)
        saveSnapshot(collectionPlayerId = 2L, receivedAt = at(60))
        // 첫 쪽을 읽을 때 다른 실행이 새 트랜잭션으로 체크포인트를 올린다
        val racingSnapshotRepository = mockk<CollectionPlayerSnapshotJpaRepository>()
        var raced = false
        every { racingSnapshotRepository.findAllAfter(receivedAt = any(), collectionPlayerId = any(), limit = any()) } answers {
            if (!raced) {
                raced = true
                transactionRunner.run { em, _ ->
                    em
                        .find(PlayerPercentileCheckpointEntity::class.java, PlayerPercentileCheckpointEntity.SINGLETON_ID)
                        .advance(at(120))
                }
            }
            snapshotRepository.findAllAfter(receivedAt = firstArg(), collectionPlayerId = secondArg(), limit = thirdArg())
        }
        val racingSut = syncer(snapshotRepository = racingSnapshotRepository)

        // when, then
        assertThatThrownBy { racingSut.sync(syncFrom = null, overwrite = false) }
            .isInstanceOf(ObjectOptimisticLockingFailureException::class.java)
        assertThat(checkpoint().syncedReceivedAt).isEqualTo(at(120))
        assertThat(checkpoint().runCount).isEqualTo(2)
        // 겹침을 알릴 뿐 앞서 커밋한 쪽의 값 줄은 남는다
        assertThat(valueRepository.existsById(2L)).isTrue()
    }

    @Test
    fun `되돌려 옮겨도 지점은 뒤로 가지 않는다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        checkpointRepository.save(PlayerPercentileCheckpointEntity().apply { advance(at(120)) })

        // when
        val result = sut.sync(syncFrom = at(-24 * 60), overwrite = false)

        // then
        assertThat(result.insertedCount).isEqualTo(1)
        assertThat(result.previousSyncedReceivedAt).isEqualTo(at(120))
        assertThat(result.syncedReceivedAt).isEqualTo(at(120))
        assertThat(checkpoint().syncedReceivedAt).isEqualTo(at(120))
    }

    @Test
    fun `여러 쪽을 옮겨도 영속성 컨텍스트에 스냅샷이 쌓이지 않는다`() {
        // given
        (1L..7L).forEach { saveSnapshot(collectionPlayerId = it, receivedAt = baseAt.plusSeconds(it)) }
        val pagedSut = syncer(properties = PlayerPercentileProperties(syncPageSize = 2))
        // 스텝은 트랜잭션 매니저 없이(ResourcelessTransactionManager) 돌고, 그동안 영속성 컨텍스트 하나가 열려 있다
        val step = TransactionTemplate(ResourcelessTransactionManager())

        // when
        val (result, stepEntityCount) =
            step.execute {
                val result = pagedSut.sync(syncFrom = null, overwrite = false)
                result to entityManager.unwrap(Session::class.java).statistics.entityCount
            }

        // then
        assertThat(result.readCount).isEqualTo(7)
        assertThat(result.insertedCount).isEqualTo(7)
        assertThat(stepEntityCount).isZero()
    }

    @Test
    fun `쪽을 쓰는 동안 스냅샷 엔티티를 들고 있지 않는다`() {
        // given
        (1L..5L).forEach { saveSnapshot(collectionPlayerId = it, receivedAt = baseAt.plusSeconds(it)) }
        saveValue(collectionPlayerId = 1L, receivedAt = at(-60), trophies = 1)
        // 값 저장소를 부를 때마다 그 쪽의 트랜잭션에 든 스냅샷 엔티티 수를 적은 뒤 진짜 저장소에 넘긴다
        val managedSnapshotCounts = mutableListOf<Int>()
        val watchingValueRepository = mockk<PlayerPercentileValueJpaRepository>()
        every { watchingValueRepository.findAllById(any()) } answers {
            managedSnapshotCounts += managedSnapshotCount()
            valueRepository.findAllById(firstArg())
        }
        every { watchingValueRepository.saveAll(any<Iterable<PlayerPercentileValueEntity>>()) } answers {
            managedSnapshotCounts += managedSnapshotCount()
            valueRepository.saveAll(firstArg<Iterable<PlayerPercentileValueEntity>>())
        }
        val pagedSut =
            syncer(
                valueRepository = watchingValueRepository,
                properties = PlayerPercentileProperties(syncPageSize = 2),
            )

        // when
        val result = pagedSut.sync(syncFrom = null, overwrite = false)

        // then
        assertThat(result.updatedCount).isEqualTo(1)
        assertThat(result.insertedCount).isEqualTo(4)
        // 쪽 셋 × (findAllById, saveAll)
        assertThat(managedSnapshotCounts).hasSize(6).containsOnly(0)
    }

    @Test
    fun `스냅샷 테이블과 풀 테이블은 바뀌지 않는다`() {
        // given
        collectionPlayerRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#P1").build())
        collectionPlayerRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#P2").build())
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0))
        saveSnapshot(collectionPlayerId = 2L, receivedAt = at(60))
        snapshotRepository.save(CollectionPlayerSnapshotEntity.notFound(collectionPlayerId = 3L, receivedAt = at(30)))
        val snapshotsBefore = snapshotStates()
        val poolBefore = poolStates()

        // when
        sut.sync(syncFrom = null, overwrite = false)
        sut.sync(syncFrom = Instant.EPOCH, overwrite = true)

        // then
        assertThat(snapshotStates()).isEqualTo(snapshotsBefore)
        assertThat(poolStates()).isEqualTo(poolBefore)
    }

    @Test
    fun `결과에 넣은 수 고친 수 건너뛴 수와 구성이 든다`() {
        // given
        // 1: 값 줄이 더 일러 고친다(브롤러 2)
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0), brawlers = brawlers(2))
        saveValue(collectionPlayerId = 1L, receivedAt = at(-60), trophies = 1)
        // 2: 값 줄의 받은 시각이 같아 건너뛴다
        saveSnapshot(collectionPlayerId = 2L, receivedAt = at(0), brawlers = brawlers(4))
        saveValue(collectionPlayerId = 2L, receivedAt = at(0), trophies = 2)
        // 3: 빈 계정을 넣는다(브롤러 1)
        saveSnapshot(collectionPlayerId = 3L, receivedAt = at(0), profile = emptyAccountProfile(), brawlers = brawlers(1))
        // 4: 없는 태그를 넣는다
        snapshotRepository.save(CollectionPlayerSnapshotEntity.notFound(collectionPlayerId = 4L, receivedAt = at(0)))
        // 5: 있는 계정을 넣는다(브롤러 3)
        saveSnapshot(collectionPlayerId = 5L, receivedAt = at(0), brawlers = brawlers(3))

        // when
        val result = sut.sync(syncFrom = null, overwrite = false)

        // then
        assertThat(result.readCount).isEqualTo(5)
        assertThat(result.insertedCount).isEqualTo(3)
        assertThat(result.updatedCount).isEqualTo(1)
        assertThat(result.skippedCount).isEqualTo(1)
        assertThat(result.foundCount).isEqualTo(3)
        assertThat(result.notFoundCount).isEqualTo(1)
        assertThat(result.emptyAccountCount).isEqualTo(1)
        assertThat(result.brawlerCountSum).isEqualTo(6)
        assertThat(result.previousSyncedReceivedAt).isNull()
        assertThat(result.syncedReceivedAt).isEqualTo(at(0))
        assertThat(result.elapsedMillis).isNotNegative()
    }

    @Test
    fun `구성은 쓴 줄에서만 센다`() {
        // given
        saveSnapshot(collectionPlayerId = 1L, receivedAt = at(0), brawlers = brawlers(3))
        saveSnapshot(collectionPlayerId = 2L, receivedAt = at(0), profile = emptyAccountProfile(), brawlers = brawlers(1))
        snapshotRepository.save(CollectionPlayerSnapshotEntity.notFound(collectionPlayerId = 3L, receivedAt = at(0)))
        sut.sync(syncFrom = null, overwrite = false)

        // when
        val result = sut.sync(syncFrom = null, overwrite = false)

        // then
        assertThat(result.readCount).isEqualTo(3)
        assertThat(result.skippedCount).isEqualTo(3)
        assertThat(result.foundCount).isZero()
        assertThat(result.notFoundCount).isZero()
        assertThat(result.emptyAccountCount).isZero()
        assertThat(result.brawlerCountSum).isZero()
    }

    private fun at(minutes: Long): Instant = baseAt.plus(Duration.ofMinutes(minutes))

    private fun saveSnapshot(
        collectionPlayerId: Long,
        receivedAt: Instant,
        profile: CollectionPlayerSnapshotProfileEmbeddable = aProfile(),
        brawlers: List<CollectionPlayerSnapshotBrawler> = listOf(aBrawler()),
    ) {
        snapshotRepository.save(
            aCollectionPlayerSnapshotEntity()
                .withCollectionPlayerId(collectionPlayerId)
                .withReceivedAt(receivedAt)
                .withProfile(profile)
                .withBrawlers(brawlers)
                .build(),
        )
    }

    private fun receiveAgain(
        collectionPlayerId: Long,
        receivedAt: Instant,
        trophies: Int,
    ) {
        val snapshot = snapshotRepository.findById(collectionPlayerId).get()
        snapshot.updateFound(
            profile = aProfile().copy(trophies = trophies),
            brawlers = snapshot.brawlers!!,
            receivedAt = receivedAt,
        )
        snapshotRepository.save(snapshot)
    }

    private fun markNotFound(
        collectionPlayerId: Long,
        receivedAt: Instant,
    ) {
        val snapshot = snapshotRepository.findById(collectionPlayerId).get()
        snapshot.markNotFound(receivedAt)
        snapshotRepository.save(snapshot)
    }

    /** 브롤러 묶음을 배열이 아닌 값으로 바꾼다. 앱 코드로는 이런 줄을 만들 수 없어 SQL 로 쓴다. */
    private fun breakBrawlers(collectionPlayerId: Long) {
        jdbcTemplate.update(
            "update collection_player_snapshot set brawlers = ? where collection_player_id = ?",
            """{"broken": true}""",
            collectionPlayerId,
        )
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

    private fun twistValue(
        collectionPlayerId: Long,
        trophies: Int,
    ) {
        val row =
            valueRepository
                .findAllRowsAfter(receivedAt = Instant.EPOCH, collectionPlayerId = 0L, limit = 100L)
                .single { it.collectionPlayerId == collectionPlayerId }
        transactionRunner.run { em, _ ->
            em.find(PlayerPercentileValueEntity::class.java, collectionPlayerId).update(row.copy(trophies = trophies))
        }
    }

    private fun value(collectionPlayerId: Long): PlayerPercentileValueEntity = valueRepository.findById(collectionPlayerId).get()

    private fun checkpoint(): PlayerPercentileCheckpointEntity =
        checkpointRepository.findById(PlayerPercentileCheckpointEntity.SINGLETON_ID).get()

    private fun brawlers(count: Int): List<CollectionPlayerSnapshotBrawler> = (0 until count).map { aBrawler(16000000L + it) }

    private fun emptyAccountProfile(): CollectionPlayerSnapshotProfileEmbeddable =
        aProfile().copy(
            trophies = 0,
            highestTrophies = 0,
            expLevel = 1,
            victories3vs3 = 0,
            victoriesSolo = 0,
            victoriesDuo = 0,
        )

    private fun snapshotStates(): List<List<Any?>> =
        snapshotRepository.findAll().sortedBy { it.collectionPlayerId }.map {
            listOf(it.collectionPlayerId, it.receivedAt, it.result, it.profile, it.brawlers, it.createdAt, it.updatedAt)
        }

    private fun poolStates(): List<List<Any?>> =
        collectionPlayerRepository.findAll().sortedBy { it.id }.map {
            listOf(it.id, it.brawlStarsTag, it.status, it.createdAt, it.updatedAt)
        }

    /** 지금 트랜잭션의 영속성 컨텍스트에 든 스냅샷 엔티티 수. */
    private fun managedSnapshotCount(): Int =
        entityManager
            .unwrap(Session::class.java)
            .statistics.entityKeys
            .filterIsInstance<EntityKey>()
            .count { it.entityName == CollectionPlayerSnapshotEntity::class.java.name }

    private fun syncer(
        snapshotRepository: CollectionPlayerSnapshotJpaRepository = this.snapshotRepository,
        valueRepository: PlayerPercentileValueJpaRepository = this.valueRepository,
        properties: PlayerPercentileProperties = PlayerPercentileProperties(),
    ) = PlayerPercentileValueSyncer(
        snapshotRepository = snapshotRepository,
        valueRepository = valueRepository,
        checkpointRepository = checkpointRepository,
        transactionRunner = transactionRunner,
        properties = properties,
    )
}

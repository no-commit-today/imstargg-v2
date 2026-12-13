package com.imstargg.batch.statistics.implement.ownership

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.statistics.domain.ownership.PlayerBrawlerOwnershipSnapshot
import com.imstargg.core.enums.BuffyType
import com.imstargg.core.enums.CollectionPlayerStatus
import com.imstargg.core.enums.PlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerBuffyJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerGadgetJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerGearJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerHyperChargeJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerStarPowerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerEntityFixture.Companion.aCollectionPlayerEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerBrawlerBuffyEntityFixture.Companion.aPlayerBrawlerBuffyEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerBrawlerEntityFixture.Companion.aPlayerBrawlerEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerBrawlerGadgetEntityFixture.Companion.aPlayerBrawlerGadgetEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerBrawlerGearEntityFixture.Companion.aPlayerBrawlerGearEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerBrawlerHyperChargeEntityFixture.Companion.aPlayerBrawlerHyperChargeEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerBrawlerStarPowerEntityFixture.Companion.aPlayerBrawlerStarPowerEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerEntityFixture.Companion.aPlayerEntity
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test

class BrawlerItemOwnershipStatsReaderTest(
    private val sut: BrawlerItemOwnershipStatsReader,
    private val collectionPlayerJpaRepository: CollectionPlayerJpaRepository,
    private val playerJpaRepository: PlayerJpaRepository,
    private val playerBrawlerJpaRepository: PlayerBrawlerJpaRepository,
    private val playerBrawlerGearJpaRepository: PlayerBrawlerGearJpaRepository,
    private val playerBrawlerGadgetJpaRepository: PlayerBrawlerGadgetJpaRepository,
    private val playerBrawlerStarPowerJpaRepository: PlayerBrawlerStarPowerJpaRepository,
    private val playerBrawlerHyperChargeJpaRepository: PlayerBrawlerHyperChargeJpaRepository,
    private val playerBrawlerBuffyJpaRepository: PlayerBrawlerBuffyJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `stats_player 에 등록된 플레이어의 브롤러별 아이템 소유 스냅샷을 읽는다`() {
        // given - stats_player 에 등록된 P1 (브롤러 A: 아이템 5종, 브롤러 B: 아이템 없음)
        collectionPlayerJpaRepository.save(CollectionPlayerEntity(brawlStarsTag = "#P1", statsTarget = true))
        val player1 = playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#P1").build())
        val brawlerA =
            playerBrawlerJpaRepository.save(
                aPlayerBrawlerEntity()
                    .withPlayer(player1)
                    .withBrawlerBrawlStarsId(16000001L)
                    .withTrophies(600)
                    .build(),
            )
        playerBrawlerJpaRepository.save(
            aPlayerBrawlerEntity()
                .withPlayer(player1)
                .withBrawlerBrawlStarsId(16000002L)
                .withTrophies(100)
                .build(),
        )
        playerBrawlerGearJpaRepository.save(
            aPlayerBrawlerGearEntity().withPlayerBrawler(brawlerA).withGearBrawlStarsId(62000001L).build(),
        )
        playerBrawlerGadgetJpaRepository.save(
            aPlayerBrawlerGadgetEntity().withPlayerBrawler(brawlerA).withGadgetBrawlStarsId(23000001L).build(),
        )
        playerBrawlerStarPowerJpaRepository.save(
            aPlayerBrawlerStarPowerEntity().withPlayerBrawler(brawlerA).withStarPowerBrawlStarsId(23000101L).build(),
        )
        playerBrawlerHyperChargeJpaRepository.save(
            aPlayerBrawlerHyperChargeEntity().withPlayerBrawler(brawlerA).withHyperChargeBrawlStarsId(23000201L).build(),
        )
        playerBrawlerBuffyJpaRepository.save(
            aPlayerBrawlerBuffyEntity().withPlayerBrawler(brawlerA).withBuffyType(BuffyType.entries.first()).build(),
        )

        // stats_player 미등록 P2 는 결과에서 제외되어야 한다
        val player2 = playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#P2").build())
        playerBrawlerJpaRepository.save(
            aPlayerBrawlerEntity().withPlayer(player2).withBrawlerBrawlStarsId(16000003L).build(),
        )

        // when
        val snapshots = mutableListOf<PlayerBrawlerOwnershipSnapshot>()
        val totalRead = sut.read { snapshots += it }

        // then - totalRead 는 표시된 풀에 있는 등록 플레이어 수
        assertThat(totalRead).isEqualTo(1L)
        assertThat(snapshots).hasSize(2)
        assertThat(snapshots.map { it.brawlerBrawlStarsId })
            .containsExactlyInAnyOrder(16000001L, 16000002L)

        val snapshotA = snapshots.first { it.brawlerBrawlStarsId == 16000001L }
        assertThat(snapshotA.playerBrawlerId).isEqualTo(brawlerA.id)
        assertThat(snapshotA.trophies).isEqualTo(600)
        assertThat(snapshotA.gearBrawlStarsIds).containsExactly(62000001L)
        assertThat(snapshotA.gadgetBrawlStarsIds).containsExactly(23000001L)
        assertThat(snapshotA.starPowerBrawlStarsIds).containsExactly(23000101L)
        assertThat(snapshotA.hyperChargeBrawlStarsIds).containsExactly(23000201L)
        assertThat(snapshotA.buffyTypes).containsExactly(BuffyType.entries.first())

        val snapshotB = snapshots.first { it.brawlerBrawlStarsId == 16000002L }
        assertThat(snapshotB.gearBrawlStarsIds).isEmpty()
        assertThat(snapshotB.buffyTypes).isEmpty()
    }

    @Test
    fun `stats_player 에 있어도 삭제된 플레이어의 브롤러는 읽지 않는다`() {
        // given - 같은 페이지에 ACTIVE P1 과 DELETED P2 (/players 404 로 삭제돼도 stats_player 행은 남는다)
        collectionPlayerJpaRepository.save(CollectionPlayerEntity(brawlStarsTag = "#P1", statsTarget = true))
        collectionPlayerJpaRepository.save(CollectionPlayerEntity(brawlStarsTag = "#P2", statsTarget = true))
        val activePlayer = playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#P1").build())
        val deletedPlayer =
            playerJpaRepository.save(
                aPlayerEntity().withBrawlStarsTag("#P2").withStatus(PlayerStatus.DELETED).build(),
            )
        playerBrawlerJpaRepository.save(
            aPlayerBrawlerEntity().withPlayer(activePlayer).withBrawlerBrawlStarsId(16000001L).build(),
        )
        val deletedBrawler =
            playerBrawlerJpaRepository.save(
                aPlayerBrawlerEntity().withPlayer(deletedPlayer).withBrawlerBrawlStarsId(16000002L).build(),
            )
        playerBrawlerGearJpaRepository.save(
            aPlayerBrawlerGearEntity().withPlayerBrawler(deletedBrawler).withGearBrawlStarsId(62000001L).build(),
        )

        // when
        val snapshots = mutableListOf<PlayerBrawlerOwnershipSnapshot>()
        val totalRead = sut.read { snapshots += it }

        // then - totalRead 는 표시된 풀에 있는 ACTIVE 등록 플레이어 수, 스냅샷은 ACTIVE 플레이어 것만
        assertThat(totalRead).isEqualTo(1L)
        assertThat(snapshots.map { it.brawlerBrawlStarsId }).containsExactly(16000001L)
    }

    @Test
    fun `풀에 있어도 표시가 없는 플레이어의 브롤러는 읽지 않는다`() {
        // given - 풀에 있지만 표시가 없는 #P1
        collectionPlayerJpaRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#P1").withStatsTarget(false).build())
        saveRegisteredPlayerWithBrawler("#P1", 16000001L)

        // when
        val snapshots = mutableListOf<PlayerBrawlerOwnershipSnapshot>()
        val totalRead = sut.read { snapshots += it }

        // then
        assertThat(totalRead).isEqualTo(0L)
        assertThat(snapshots).isEmpty()
    }

    @Test
    fun `풀에 없는 등록 플레이어의 브롤러는 읽지 않는다`() {
        // given - 등록됐지만 풀에 없는 #P1
        saveRegisteredPlayerWithBrawler("#P1", 16000001L)

        // when
        val snapshots = mutableListOf<PlayerBrawlerOwnershipSnapshot>()
        val totalRead = sut.read { snapshots += it }

        // then
        assertThat(totalRead).isEqualTo(0L)
        assertThat(snapshots).isEmpty()
    }

    @Test
    fun `풀의 상태가 전투 기록 없음이어도 표시됐으면 읽는다`() {
        // given - battlelog 만 숨긴 계정의 프로필은 정상이라 소유 통계에 들어간다
        collectionPlayerJpaRepository.save(
            aCollectionPlayerEntity()
                .withBrawlStarsTag("#P1")
                .withStatus(CollectionPlayerStatus.BATTLE_LOG_UNAVAILABLE)
                .withStatsTarget(true)
                .build(),
        )
        saveRegisteredPlayerWithBrawler("#P1", 16000001L)

        // when
        val snapshots = mutableListOf<PlayerBrawlerOwnershipSnapshot>()
        val totalRead = sut.read { snapshots += it }

        // then
        assertThat(totalRead).isEqualTo(1L)
        assertThat(snapshots.map { it.brawlerBrawlStarsId }).containsExactly(16000001L)
    }

    @Test
    fun `읽은 수는 표시된 풀에 있는 등록 플레이어의 수다`() {
        // given
        // #P1: 표시된 풀 + ACTIVE 등록 → 센다
        collectionPlayerJpaRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#P1").withStatsTarget(true).build())
        saveRegisteredPlayerWithBrawler("#P1", 16000001L)
        // #P2: 표시된 풀 + DELETED 등록 → 세지 않는다
        collectionPlayerJpaRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#P2").withStatsTarget(true).build())
        playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#P2").withStatus(PlayerStatus.DELETED).build())
        // #P3: 표시 없는 풀 + ACTIVE 등록 → 세지 않는다
        collectionPlayerJpaRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#P3").withStatsTarget(false).build())
        saveRegisteredPlayerWithBrawler("#P3", 16000003L)
        // #P4: 풀에 없는 ACTIVE 등록 → 세지 않는다
        saveRegisteredPlayerWithBrawler("#P4", 16000004L)
        // #P5: 표시된 풀에만 있고 등록되지 않음 → 세지 않는다
        collectionPlayerJpaRepository.save(aCollectionPlayerEntity().withBrawlStarsTag("#P5").withStatsTarget(true).build())

        // when
        val snapshots = mutableListOf<PlayerBrawlerOwnershipSnapshot>()
        val totalRead = sut.read { snapshots += it }

        // then
        assertThat(totalRead).isEqualTo(1L)
        assertThat(snapshots.map { it.brawlerBrawlStarsId }).containsExactly(16000001L)
    }

    @Test
    fun `등록 플레이어가 한 쪽(1000)을 넘어도 모두 읽는다`() {
        // given - 1,001명 모두 표시된 풀에 있다
        val tags = (1..1001).map { "#P%04d".format(it) }
        collectionPlayerJpaRepository.saveAll(
            tags.map { aCollectionPlayerEntity().withBrawlStarsTag(it).withStatsTarget(true).build() },
        )
        saveRegisteredPlayersWithBrawler(tags)

        // when
        val snapshots = mutableListOf<PlayerBrawlerOwnershipSnapshot>()
        val totalRead = sut.read { snapshots += it }

        // then
        assertThat(totalRead).isEqualTo(1001L)
        assertThat(snapshots).hasSize(1001)
    }

    @Test
    fun `한 쪽이 모두 표시 없는 플레이어여도 다음 쪽을 읽는다`() {
        // given - 등록 순서로 앞 1,000명은 표시 없음, 1,001번째만 표시됨
        val tags = (1..1001).map { "#P%04d".format(it) }
        collectionPlayerJpaRepository.saveAll(
            tags.mapIndexed { index, tag ->
                aCollectionPlayerEntity().withBrawlStarsTag(tag).withStatsTarget(index == tags.lastIndex).build()
            },
        )
        saveRegisteredPlayersWithBrawler(tags)

        // when
        val snapshots = mutableListOf<PlayerBrawlerOwnershipSnapshot>()
        val totalRead = sut.read { snapshots += it }

        // then
        assertThat(totalRead).isEqualTo(1L)
        assertThat(snapshots).hasSize(1)
    }

    private fun saveRegisteredPlayerWithBrawler(
        tag: String,
        brawlerBrawlStarsId: Long,
    ) {
        val player = playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag(tag).build())
        playerBrawlerJpaRepository.save(
            aPlayerBrawlerEntity().withPlayer(player).withBrawlerBrawlStarsId(brawlerBrawlStarsId).build(),
        )
    }

    /** 태그 순서대로 등록해 player id 가 태그 순서를 따르게 한다. */
    private fun saveRegisteredPlayersWithBrawler(tags: List<String>) {
        val players = playerJpaRepository.saveAll(tags.map { aPlayerEntity().withBrawlStarsTag(it).build() })
        playerBrawlerJpaRepository.saveAll(
            players.map { aPlayerBrawlerEntity().withPlayer(it).withBrawlerBrawlStarsId(16000001L).build() },
        )
    }
}

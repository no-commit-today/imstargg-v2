package com.imstargg.worker.brawlstars.implement.collection

import com.imstargg.CoreWorkerContextTest
import com.imstargg.client.brawlstars.response.AccessoryResponse
import com.imstargg.client.brawlstars.response.BrawlerBuffiesResponse
import com.imstargg.client.brawlstars.response.BrawlerStatResponse
import com.imstargg.client.brawlstars.response.GearStatResponse
import com.imstargg.client.brawlstars.response.PlayerClubResponse
import com.imstargg.client.brawlstars.response.PlayerIconResponse
import com.imstargg.client.brawlstars.response.PlayerResponse
import com.imstargg.client.brawlstars.response.SkinResponse
import com.imstargg.core.enums.CollectionPlayerSnapshotResult
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotBrawler
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotGear
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerSnapshotJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerSnapshotEntityFixture.Companion.aCollectionPlayerSnapshotEntity
import com.imstargg.worker.brawlstars.domain.collection.CollectionPlayerSnapshotWrite
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import java.time.Instant

class CollectionPlayerSnapshotWriterTest(
    private val sut: CollectionPlayerSnapshotWriter,
    private val snapshotRepository: CollectionPlayerSnapshotJpaRepository,
    private val cleanUp: CleanUp,
) : CoreWorkerContextTest() {
    private val receivedAt = Instant.parse("2026-12-11T01:00:00Z")

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `줄이 없으면 넣는다`() {
        // given
        val response = aResponse()

        // when
        val actual = sut.writeFound(collectionPlayerId = 7L, response = response, receivedAt = receivedAt)

        // then
        assertThat(actual).isEqualTo(CollectionPlayerSnapshotWrite(inserted = true, previousReceivedAt = null))
        val saved = snapshotRepository.findById(7L).orElseThrow()
        assertThat(saved.result).isEqualTo(CollectionPlayerSnapshotResult.FOUND)
        assertThat(saved.receivedAt).isEqualTo(receivedAt)
        val profile = saved.profile!!
        assertThat(profile.name).isEqualTo("테스터")
        assertThat(profile.nameColor).isEqualTo("0xff0000ff")
        assertThat(profile.iconBrawlStarsId).isEqualTo(28000001L)
        assertThat(profile.trophies).isEqualTo(54000)
        assertThat(profile.highestTrophies).isEqualTo(60000)
        assertThat(profile.expLevel).isEqualTo(300)
        assertThat(profile.expPoints).isEqualTo(123456)
        assertThat(profile.qualifiedFromChampionshipChallenge).isTrue()
        assertThat(profile.victories3vs3).isEqualTo(20000)
        assertThat(profile.victoriesSolo).isEqualTo(3000)
        assertThat(profile.victoriesDuo).isEqualTo(4000)
        assertThat(profile.bestRoboRumbleTime).isEqualTo(5)
        assertThat(profile.bestTimeAsBigBrawler).isEqualTo(6)
        assertThat(profile.totalPrestigeLevel).isEqualTo(7)
        assertThat(profile.fame).isEqualTo(8000)
        assertThat(profile.fameTierName).isEqualTo("Fame Tier")
        assertThat(profile.rankedSeasonId).isEqualTo(9)
        assertThat(profile.rankedRank).isEqualTo(18)
        assertThat(profile.rankedRankName).isEqualTo("Masters")
        assertThat(profile.rankedElo).isEqualTo(1800)
        assertThat(profile.highestSeasonRankedRank).isEqualTo(19)
        assertThat(profile.highestSeasonRankedRankName).isEqualTo("Legendary")
        assertThat(profile.highestSeasonRankedElo).isEqualTo(1900)
        assertThat(profile.highestAllTimeRankedRank).isEqualTo(20)
        assertThat(profile.highestAllTimeRankedRankName).isEqualTo("Pro")
        assertThat(profile.highestAllTimeRankedElo).isEqualTo(2000)
        assertThat(profile.clubBrawlStarsTag).isEqualTo("#CLUB1234")
        assertThat(profile.clubName).isEqualTo("테스트 클럽")
        assertThat(saved.brawlers).containsExactly(
            CollectionPlayerSnapshotBrawler(
                brawlerBrawlStarsId = 16000000L,
                power = 11,
                rank = 30,
                trophies = 800,
                highestTrophies = 900,
                prestigeLevel = 2,
                currentWinStreak = 3,
                maxWinStreak = 4,
                skinBrawlStarsId = 29000001L,
                buffyHyperCharge = true,
                buffyGadget = false,
                buffyStarPower = true,
                gadgetBrawlStarsIds = listOf(23000001L, 23000002L),
                starPowerBrawlStarsIds = listOf(23000003L),
                hyperChargeBrawlStarsIds = listOf(23000004L),
                gears = listOf(CollectionPlayerSnapshotGear(brawlStarsId = 62000001L, level = 3)),
            ),
            CollectionPlayerSnapshotBrawler(
                brawlerBrawlStarsId = 16000001L,
                power = 9,
                rank = 20,
                trophies = 500,
                highestTrophies = 600,
            ),
        )
    }

    @Test
    fun `줄이 있으면 통째로 고치고 앞선 받은 시각을 돌려준다`() {
        // given
        val previousReceivedAt = Instant.parse("2026-12-10T00:00:00Z")
        snapshotRepository.save(
            aCollectionPlayerSnapshotEntity().withCollectionPlayerId(7L).withReceivedAt(previousReceivedAt).build(),
        )

        // when
        val actual = sut.writeFound(collectionPlayerId = 7L, response = aResponse(), receivedAt = receivedAt)

        // then
        assertThat(actual).isEqualTo(CollectionPlayerSnapshotWrite(inserted = false, previousReceivedAt = previousReceivedAt))
        assertThat(snapshotRepository.count()).isEqualTo(1)
        val saved = snapshotRepository.findById(7L).orElseThrow()
        assertThat(saved.receivedAt).isEqualTo(receivedAt)
        assertThat(saved.profile!!.name).isEqualTo("테스터")
        assertThat(saved.profile!!.expLevel).isEqualTo(300)
        assertThat(saved.brawlers!!.map { it.brawlerBrawlStarsId }).containsExactly(16000000L, 16000001L)
    }

    @Test
    fun `없는 태그는 결과만 바꾸고 값은 남긴다`() {
        // given
        val previousReceivedAt = Instant.parse("2026-12-10T00:00:00Z")
        val before =
            snapshotRepository.save(
                aCollectionPlayerSnapshotEntity().withCollectionPlayerId(7L).withReceivedAt(previousReceivedAt).build(),
            )
        val profileBefore = before.profile
        val brawlersBefore = before.brawlers

        // when
        val actual = sut.writeNotFound(collectionPlayerId = 7L, receivedAt = receivedAt)

        // then
        assertThat(actual).isEqualTo(CollectionPlayerSnapshotWrite(inserted = false, previousReceivedAt = previousReceivedAt))
        val saved = snapshotRepository.findById(7L).orElseThrow()
        assertThat(saved.result).isEqualTo(CollectionPlayerSnapshotResult.NOT_FOUND)
        assertThat(saved.receivedAt).isEqualTo(receivedAt)
        assertThat(saved.profile).isEqualTo(profileBefore)
        assertThat(saved.brawlers).isEqualTo(brawlersBefore)
    }

    @Test
    fun `처음부터 없는 태그는 값 없는 줄을 넣는다`() {
        // when
        val actual = sut.writeNotFound(collectionPlayerId = 8L, receivedAt = receivedAt)

        // then
        assertThat(actual).isEqualTo(CollectionPlayerSnapshotWrite(inserted = true, previousReceivedAt = null))
        val saved = snapshotRepository.findById(8L).orElseThrow()
        assertThat(saved.result).isEqualTo(CollectionPlayerSnapshotResult.NOT_FOUND)
        assertThat(saved.receivedAt).isEqualTo(receivedAt)
        assertThat(saved.profile).isNull()
        assertThat(saved.brawlers).isNull()
    }

    @Test
    fun `경쟁전 값이 없는 응답은 0 과 null 로 적는다`() {
        // given
        val response =
            aResponse().copy(
                fame = 0,
                fameTierName = null,
                rankedSeasonId = 0,
                rankedRank = 0,
                rankedRankName = null,
                rankedElo = 0,
                highestSeasonRankedRank = 0,
                highestSeasonRankedRankName = null,
                highestSeasonRankedElo = 0,
                highestAllTimeRankedRank = 0,
                highestAllTimeRankedRankName = null,
                highestAllTimeRankedElo = 0,
                club = null,
            )

        // when
        sut.writeFound(collectionPlayerId = 9L, response = response, receivedAt = receivedAt)

        // then
        val profile = snapshotRepository.findById(9L).orElseThrow().profile!!
        assertThat(profile.fame).isZero()
        assertThat(profile.fameTierName).isNull()
        assertThat(profile.rankedSeasonId).isZero()
        assertThat(profile.rankedRank).isZero()
        assertThat(profile.rankedRankName).isNull()
        assertThat(profile.rankedElo).isZero()
        assertThat(profile.highestSeasonRankedRank).isZero()
        assertThat(profile.highestSeasonRankedRankName).isNull()
        assertThat(profile.highestSeasonRankedElo).isZero()
        assertThat(profile.highestAllTimeRankedRank).isZero()
        assertThat(profile.highestAllTimeRankedRankName).isNull()
        assertThat(profile.highestAllTimeRankedElo).isZero()
        assertThat(profile.clubBrawlStarsTag).isNull()
        assertThat(profile.clubName).isNull()
    }

    private fun aResponse() =
        PlayerResponse(
            tag = "#TESTER",
            name = "테스터",
            nameColor = "0xff0000ff",
            icon = PlayerIconResponse(id = 28000001L),
            trophies = 54000,
            highestTrophies = 60000,
            expLevel = 300,
            expPoints = 123456,
            isQualifiedFromChampionshipChallenge = true,
            victories3vs3 = 20000,
            victoriesSolo = 3000,
            victoriesDuo = 4000,
            bestRoboRumbleTime = 5,
            bestTimeAsBigBrawler = 6,
            totalPrestigeLevel = 7,
            club = PlayerClubResponse(tag = "#CLUB1234", name = "테스트 클럽"),
            brawlers =
                listOf(
                    BrawlerStatResponse(
                        id = 16000000L,
                        name = "SHELLY",
                        power = 11,
                        rank = 30,
                        trophies = 800,
                        highestTrophies = 900,
                        prestigeLevel = 2,
                        maxWinStreak = 4,
                        currentWinStreak = 3,
                        buffies = BrawlerBuffiesResponse(hyperCharge = true, gadget = false, starPower = true),
                        skin = SkinResponse(id = 29000001L, name = "스킨"),
                        gears = listOf(GearStatResponse(id = 62000001L, name = "GEAR", level = 3)),
                        starPowers = listOf(AccessoryResponse(id = 23000003L, name = "SP")),
                        gadgets =
                            listOf(
                                AccessoryResponse(id = 23000001L, name = "G1"),
                                AccessoryResponse(id = 23000002L, name = "G2"),
                            ),
                        hyperCharges = listOf(AccessoryResponse(id = 23000004L, name = "HC")),
                    ),
                    BrawlerStatResponse(
                        id = 16000001L,
                        name = "COLT",
                        power = 9,
                        rank = 20,
                        trophies = 500,
                        highestTrophies = 600,
                        prestigeLevel = 0,
                        buffies = BrawlerBuffiesResponse(hyperCharge = false, gadget = false, starPower = false),
                        gears = emptyList(),
                        starPowers = emptyList(),
                        gadgets = emptyList(),
                        hyperCharges = emptyList(),
                    ),
                ),
            fame = 8000,
            fameTierName = "Fame Tier",
            rankedSeasonId = 9,
            rankedRank = 18,
            rankedRankName = "Masters",
            rankedElo = 1800,
            highestSeasonRankedRank = 19,
            highestSeasonRankedRankName = "Legendary",
            highestSeasonRankedElo = 1900,
            highestAllTimeRankedRank = 20,
            highestAllTimeRankedRankName = "Pro",
            highestAllTimeRankedElo = 2000,
        )
}

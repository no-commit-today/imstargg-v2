package com.imstargg.batch.brawlstars.implement.profile

import com.imstargg.CoreBatchContextTest
import com.imstargg.client.brawlstars.response.AccessoryResponse
import com.imstargg.client.brawlstars.response.BrawlerBuffiesResponse
import com.imstargg.client.brawlstars.response.BrawlerStatResponse
import com.imstargg.client.brawlstars.response.GearStatResponse
import com.imstargg.client.brawlstars.response.PlayerClubResponse
import com.imstargg.client.brawlstars.response.PlayerIconResponse
import com.imstargg.client.brawlstars.response.PlayerResponse
import com.imstargg.client.brawlstars.response.SkinResponse
import com.imstargg.core.enums.BuffyType
import com.imstargg.core.enums.PlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerBrawlerSkinEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerClubEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerRankedRankEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerBuffyJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerGadgetJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerGearJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerHyperChargeJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerStarPowerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.catchThrowableOfType
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.dao.DataIntegrityViolationException

class PlayerProfileWriterTest(
    private val sut: PlayerProfileWriter,
    private val playerJpaRepository: PlayerJpaRepository,
    private val playerBrawlerJpaRepository: PlayerBrawlerJpaRepository,
    private val gearJpaRepository: PlayerBrawlerGearJpaRepository,
    private val starPowerJpaRepository: PlayerBrawlerStarPowerJpaRepository,
    private val gadgetJpaRepository: PlayerBrawlerGadgetJpaRepository,
    private val hyperChargeJpaRepository: PlayerBrawlerHyperChargeJpaRepository,
    private val buffyJpaRepository: PlayerBrawlerBuffyJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `프로필의 모든 값을 저장한다`() {
        // when
        sut.write(aPlayerResponse())

        // then
        val player = playerJpaRepository.findAll().single()
        assertThat(player.brawlStarsTag).isEqualTo("#PLAYER")
        assertThat(player.name).isEqualTo("이름")
        assertThat(player.nameColor).isEqualTo("0xff000001")
        assertThat(player.iconBrawlStarsId).isEqualTo(28000001)
        assertThat(player.trophies).isEqualTo(1)
        assertThat(player.highestTrophies).isEqualTo(2)
        assertThat(player.expLevel).isEqualTo(3)
        assertThat(player.expPoints).isEqualTo(4)
        assertThat(player.qualifiedFromChampionshipChallenge).isTrue()
        assertThat(player.victories3vs3).isEqualTo(5)
        assertThat(player.victoriesSolo).isEqualTo(6)
        assertThat(player.victoriesDuo).isEqualTo(7)
        assertThat(player.bestRoboRumbleTime).isEqualTo(8)
        assertThat(player.bestTimeAsBigBrawler).isEqualTo(9)
        assertThat(player.totalPrestigeLevel).isEqualTo(10)
        assertThat(player.club).isEqualTo(PlayerClubEmbeddable(brawlStarsTag = "#CLUB", name = "클럽"))
        assertThat(player.fame).isEqualTo(11)
        assertThat(player.fameTierName).isEqualTo("명성")
        assertThat(player.rankedSeasonId).isEqualTo(12)
        assertThat(player.rankedRank).isEqualTo(PlayerRankedRankEmbeddable(value = 13, name = "지금"))
        assertThat(player.rankedElo).isEqualTo(14)
        assertThat(player.highestSeasonRankedRank).isEqualTo(PlayerRankedRankEmbeddable(value = 15, name = "시즌"))
        assertThat(player.highestSeasonRankedElo).isEqualTo(16)
        assertThat(player.highestAllTimeRankedRank).isEqualTo(PlayerRankedRankEmbeddable(value = 17, name = "역대"))
        assertThat(player.highestAllTimeRankedElo).isEqualTo(18)
        assertThat(player.status).isEqualTo(PlayerStatus.ACTIVE)
    }

    @Test
    fun `보유 브롤러와 아이템과 버피를 저장한다`() {
        // given
        val response =
            aPlayerResponse().copy(
                brawlers =
                    listOf(
                        aBrawlerStatResponse().copy(
                            gears = listOf(gear(62000001), gear(62000002)),
                            starPowers = listOf(accessory(23000001)),
                            gadgets = listOf(accessory(23000002), accessory(23000003)),
                            hyperCharges = listOf(accessory(23000004)),
                            buffies = BrawlerBuffiesResponse(hyperCharge = true, gadget = true, starPower = false),
                        ),
                    ),
            )

        // when
        sut.write(response)

        // then
        val brawler = playerBrawlerJpaRepository.findAll().single()
        assertThat(brawler.player.id).isEqualTo(playerJpaRepository.findAll().single().id)
        assertThat(brawler.brawlerBrawlStarsId).isEqualTo(16000001)
        assertThat(brawler.power).isEqualTo(21)
        assertThat(brawler.rank).isEqualTo(22)
        assertThat(brawler.trophies).isEqualTo(23)
        assertThat(brawler.highestTrophies).isEqualTo(24)
        assertThat(brawler.prestigeLevel).isEqualTo(25)
        assertThat(brawler.maxWinStreak).isEqualTo(26)
        assertThat(brawler.currentWinStreak).isEqualTo(27)
        assertThat(brawler.skin).isEqualTo(PlayerBrawlerSkinEmbeddable(brawlStarsId = 29000001, name = "스킨"))
        assertThat(gearJpaRepository.findAll().map { it.gearBrawlStarsId }).containsExactlyInAnyOrder(62000001, 62000002)
        assertThat(starPowerJpaRepository.findAll().map { it.starPowerBrawlStarsId }).containsExactly(23000001)
        assertThat(gadgetJpaRepository.findAll().map { it.gadgetBrawlStarsId })
            .containsExactlyInAnyOrder(23000002, 23000003)
        assertThat(hyperChargeJpaRepository.findAll().map { it.hyperChargeBrawlStarsId }).containsExactly(23000004)
        assertThat(buffyJpaRepository.findAll().map { it.buffyType })
            .containsExactlyInAnyOrder(BuffyType.GADGET, BuffyType.HYPER_CHARGE)
    }

    @Test
    fun `아이템은 가진 브롤러에 붙는다`() {
        // given
        val response =
            aPlayerResponse().copy(
                brawlers =
                    listOf(
                        aBrawlerStatResponse().copy(id = 16000001, gears = listOf(gear(62000001))),
                        aBrawlerStatResponse().copy(
                            id = 16000002,
                            gears = listOf(gear(62000001)),
                            buffies = BrawlerBuffiesResponse(hyperCharge = false, gadget = false, starPower = true),
                        ),
                    ),
            )

        // when
        sut.write(response)

        // then
        val brawlerIds = playerBrawlerJpaRepository.findAll().associate { it.id!! to it.brawlerBrawlStarsId }
        assertThat(gearJpaRepository.findAll().map { brawlerIds[it.playerBrawler.id] })
            .containsExactlyInAnyOrder(16000001, 16000002)
        val buffy = buffyJpaRepository.findAll().single()
        assertThat(brawlerIds[buffy.playerBrawler.id]).isEqualTo(16000002)
        assertThat(buffy.buffyType).isEqualTo(BuffyType.STAR_POWER)
    }

    @Test
    fun `클럽이 없으면 클럽 없음으로 저장한다`() {
        // when
        sut.write(aPlayerResponse().copy(tag = "#EMPTY", club = PlayerClubResponse(tag = null, name = null)))
        sut.write(aPlayerResponse().copy(tag = "#NULL", club = null))

        // then
        assertThat(playerJpaRepository.findAll().map { it.brawlStarsTag to it.club })
            .containsExactlyInAnyOrder("#EMPTY" to null, "#NULL" to null)
    }

    @Test
    fun `이름이 없는 랭크와 명성과 스킨은 빈 값으로 저장한다`() {
        // when
        sut.write(
            aPlayerResponse().copy(
                fameTierName = null,
                rankedRankName = null,
                highestSeasonRankedRankName = null,
                highestAllTimeRankedRankName = null,
                brawlers =
                    listOf(
                        aBrawlerStatResponse().copy(id = 16000001, skin = null),
                        aBrawlerStatResponse().copy(id = 16000002, skin = SkinResponse(id = 29000002, name = null)),
                    ),
            ),
        )

        // then
        val player = playerJpaRepository.findAll().single()
        assertThat(player.fameTierName).isEmpty()
        assertThat(player.rankedRank).isEqualTo(PlayerRankedRankEmbeddable(value = 13, name = ""))
        assertThat(player.highestSeasonRankedRank).isEqualTo(PlayerRankedRankEmbeddable(value = 15, name = ""))
        assertThat(player.highestAllTimeRankedRank).isEqualTo(PlayerRankedRankEmbeddable(value = 17, name = ""))
        assertThat(playerBrawlerJpaRepository.findAll().map { it.brawlerBrawlStarsId to it.skin })
            .containsExactlyInAnyOrder(
                16000001L to PlayerBrawlerSkinEmbeddable(),
                16000002L to PlayerBrawlerSkinEmbeddable(brawlStarsId = 29000002, name = ""),
            )
    }

    @Test
    fun `저장하다 실패하면 플레이어도 남지 않는다`() {
        // given
        val response =
            aPlayerResponse().copy(
                brawlers = listOf(aBrawlerStatResponse().copy(gears = listOf(gear(62000001), gear(62000001)))),
            )

        // when
        val ex = catchThrowableOfType(DataIntegrityViolationException::class.java) { sut.write(response) }

        // then
        assertThat(ex).isNotNull()
        assertThat(playerJpaRepository.findAll()).isEmpty()
        assertThat(playerBrawlerJpaRepository.findAll()).isEmpty()
    }

    // 값은 필드마다 다르게 둔다. 같은 수를 쓰면 자리가 바뀐 것을 놓친다
    private fun aPlayerResponse() =
        PlayerResponse(
            tag = "#PLAYER",
            name = "이름",
            nameColor = "0xff000001",
            icon = PlayerIconResponse(id = 28000001),
            trophies = 1,
            highestTrophies = 2,
            expLevel = 3,
            expPoints = 4,
            isQualifiedFromChampionshipChallenge = true,
            victories3vs3 = 5,
            victoriesSolo = 6,
            victoriesDuo = 7,
            bestRoboRumbleTime = 8,
            bestTimeAsBigBrawler = 9,
            totalPrestigeLevel = 10,
            club = PlayerClubResponse(tag = "#CLUB", name = "클럽"),
            brawlers = emptyList(),
            fame = 11,
            fameTierName = "명성",
            rankedSeasonId = 12,
            rankedRank = 13,
            rankedRankName = "지금",
            rankedElo = 14,
            highestSeasonRankedRank = 15,
            highestSeasonRankedRankName = "시즌",
            highestSeasonRankedElo = 16,
            highestAllTimeRankedRank = 17,
            highestAllTimeRankedRankName = "역대",
            highestAllTimeRankedElo = 18,
        )

    private fun aBrawlerStatResponse() =
        BrawlerStatResponse(
            id = 16000001,
            name = "SHELLY",
            power = 21,
            rank = 22,
            trophies = 23,
            highestTrophies = 24,
            prestigeLevel = 25,
            maxWinStreak = 26,
            currentWinStreak = 27,
            buffies = BrawlerBuffiesResponse(hyperCharge = false, gadget = false, starPower = false),
            skin = SkinResponse(id = 29000001, name = "스킨"),
            gears = emptyList(),
            starPowers = emptyList(),
            gadgets = emptyList(),
            hyperCharges = emptyList(),
        )

    private fun gear(id: Long) = GearStatResponse(id = id, name = "기어", level = 3)

    private fun accessory(id: Long) = AccessoryResponse(id = id, name = "아이템")
}

package com.imstargg.batch.brawlstars.implement.profile

import com.imstargg.client.brawlstars.response.BrawlerBuffiesResponse
import com.imstargg.client.brawlstars.response.BrawlerStatResponse
import com.imstargg.client.brawlstars.response.PlayerClubResponse
import com.imstargg.client.brawlstars.response.PlayerResponse
import com.imstargg.client.brawlstars.response.SkinResponse
import com.imstargg.core.enums.BuffyType
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerBrawlerBuffyEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerBrawlerEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerBrawlerGadgetEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerBrawlerGearEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerBrawlerHyperChargeEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerBrawlerSkinEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerBrawlerStarPowerEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerClubEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.PlayerRankedRankEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerBuffyJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerGadgetJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerGearJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerHyperChargeJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerStarPowerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional

/**
 * 저장된 적 없는 플레이어의 프로필을 넣는다. 있는 줄은 고치지 않는다: 같은 태그가 있으면 유니크 제약으로 실패한다.
 *
 * 값을 옮기는 규칙은 워커의 `Player` 와 같아야 한다. 앱마다 모델을 따로 두므로 코드를 공유하지 않고 테스트로 고정한다.
 */
@Component
class PlayerProfileWriter(
    private val playerJpaRepository: PlayerJpaRepository,
    private val playerBrawlerJpaRepository: PlayerBrawlerJpaRepository,
    private val gearJpaRepository: PlayerBrawlerGearJpaRepository,
    private val starPowerJpaRepository: PlayerBrawlerStarPowerJpaRepository,
    private val gadgetJpaRepository: PlayerBrawlerGadgetJpaRepository,
    private val hyperChargeJpaRepository: PlayerBrawlerHyperChargeJpaRepository,
    private val buffyJpaRepository: PlayerBrawlerBuffyJpaRepository,
) {
    @Transactional
    fun write(response: PlayerResponse) {
        val player = playerJpaRepository.save(response.toEntity())
        val brawlers = response.brawlers.map { it.toEntity(player) to it }
        playerBrawlerJpaRepository.saveAll(brawlers.map { (brawler, _) -> brawler })
        gearJpaRepository.saveAll(
            brawlers.flatMap { (brawler, stat) -> stat.gears.map { PlayerBrawlerGearEntity(brawler, it.id) } },
        )
        starPowerJpaRepository.saveAll(
            brawlers.flatMap { (brawler, stat) -> stat.starPowers.map { PlayerBrawlerStarPowerEntity(brawler, it.id) } },
        )
        gadgetJpaRepository.saveAll(
            brawlers.flatMap { (brawler, stat) -> stat.gadgets.map { PlayerBrawlerGadgetEntity(brawler, it.id) } },
        )
        hyperChargeJpaRepository.saveAll(
            brawlers.flatMap { (brawler, stat) -> stat.hyperCharges.map { PlayerBrawlerHyperChargeEntity(brawler, it.id) } },
        )
        buffyJpaRepository.saveAll(
            brawlers.flatMap { (brawler, stat) -> stat.buffies.toBuffyTypes().map { PlayerBrawlerBuffyEntity(brawler, it) } },
        )
    }

    private fun PlayerResponse.toEntity() =
        PlayerEntity(
            brawlStarsTag = tag,
            name = name,
            nameColor = nameColor,
            iconBrawlStarsId = icon.id,
            trophies = trophies,
            highestTrophies = highestTrophies,
            expLevel = expLevel,
            expPoints = expPoints,
            qualifiedFromChampionshipChallenge = isQualifiedFromChampionshipChallenge,
            victories3vs3 = victories3vs3,
            victoriesSolo = victoriesSolo,
            victoriesDuo = victoriesDuo,
            bestRoboRumbleTime = bestRoboRumbleTime,
            bestTimeAsBigBrawler = bestTimeAsBigBrawler,
            totalPrestigeLevel = totalPrestigeLevel,
            club = club.toEntityClub(),
            fame = fame,
            fameTierName = fameTierName ?: "",
            rankedSeasonId = rankedSeasonId,
            rankedRank = PlayerRankedRankEmbeddable(rankedRank, rankedRankName ?: ""),
            rankedElo = rankedElo,
            highestSeasonRankedRank = PlayerRankedRankEmbeddable(highestSeasonRankedRank, highestSeasonRankedRankName ?: ""),
            highestSeasonRankedElo = highestSeasonRankedElo,
            highestAllTimeRankedRank = PlayerRankedRankEmbeddable(highestAllTimeRankedRank, highestAllTimeRankedRankName ?: ""),
            highestAllTimeRankedElo = highestAllTimeRankedElo,
        )

    private fun BrawlerStatResponse.toEntity(player: PlayerEntity) =
        PlayerBrawlerEntity(
            player = player,
            brawlerBrawlStarsId = id,
            power = power,
            rank = rank,
            trophies = trophies,
            highestTrophies = highestTrophies,
            prestigeLevel = prestigeLevel,
            currentWinStreak = currentWinStreak,
            maxWinStreak = maxWinStreak,
            skin = skin.toEntitySkin(),
        )

    // 클럽이 없는 플레이어는 API 가 "club": {} 로 내려준다. tag·name 이 없는 club 객체는 클럽 없음으로 다룬다
    private fun PlayerClubResponse?.toEntityClub(): PlayerClubEmbeddable? {
        val tag = this?.tag ?: return null
        val name = name ?: return null
        return PlayerClubEmbeddable(tag, name)
    }

    private fun SkinResponse?.toEntitySkin(): PlayerBrawlerSkinEmbeddable =
        if (this == null) PlayerBrawlerSkinEmbeddable() else PlayerBrawlerSkinEmbeddable(id, name ?: "")

    private fun BrawlerBuffiesResponse.toBuffyTypes(): List<BuffyType> =
        buildList {
            if (gadget) add(BuffyType.GADGET)
            if (starPower) add(BuffyType.STAR_POWER)
            if (hyperCharge) add(BuffyType.HYPER_CHARGE)
        }
}

package com.imstargg.batch.statistics.measure

import com.imstargg.core.enums.CollectionPlayerSnapshotResult
import com.imstargg.core.enums.RankedParticipationPolicy
import com.imstargg.core.enums.RankedRank
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotBrawler
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotGear
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotProfileEmbeddable
import java.time.Instant
import java.util.SplittableRandom

/**
 * 측정 자료를 ID 로 정해 만든다. 같은 ID 는 늘 같은 계정이라 시드를 이어 넣을 수 있다.
 *
 * - 2% 는 없는 태그(값이 모두 없다), 3% 는 빈 계정, 나머지는 브롤러 60~109개(109종이라 110 은 109 로 둔다)
 * - 브롤러 트로피는 9% 가 0, 나머지는 난수² × 3300. 총 트로피는 0~150,000
 * - 경쟁전은 30% 가 시즌 51 · 점수 0~12,000(랭크는 점수에 맞는 것), 나머지는 시즌 0
 */
object PlayerPercentileMeasureValueGenerator {
    const val BRAWLER_TYPE_COUNT = 109
    const val FIRST_BRAWLER_ID = 16_000_000L
    const val RANKED_SEASON_ID = 51
    private const val SEED_GAMMA = -7_046_029_254_386_353_131L

    /** 시작 점수가 알려진 랭크를 점수가 높은 차례로. 점수가 시작 점수와 같거나 높은 첫 랭크가 그 점수의 랭크다. */
    private val RANKS_BY_START_ELO_DESC = RankedParticipationPolicy.START_ELO_BY_RANK.entries.sortedByDescending { it.value }

    fun account(collectionPlayerId: Long): PlayerPercentileMeasureAccount {
        val random = SplittableRandom(collectionPlayerId * SEED_GAMMA)
        val kind = random.nextDouble()
        return when {
            kind < 0.02 -> notFound(collectionPlayerId)
            kind < 0.05 -> emptyAccount(collectionPlayerId)
            else -> playedAccount(collectionPlayerId = collectionPlayerId, random = random)
        }
    }

    /** 스냅샷 한 줄. 브롤러 묶음은 아이템까지 채운다. */
    fun snapshot(
        collectionPlayerId: Long,
        receivedAt: Instant,
    ): CollectionPlayerSnapshotEntity {
        val account = account(collectionPlayerId)
        if (account.result == CollectionPlayerSnapshotResult.NOT_FOUND) {
            return CollectionPlayerSnapshotEntity.notFound(collectionPlayerId = collectionPlayerId, receivedAt = receivedAt)
        }
        val random = SplittableRandom(collectionPlayerId)
        return CollectionPlayerSnapshotEntity.found(
            collectionPlayerId = collectionPlayerId,
            profile = profileOf(account),
            brawlers = account.brawlerIds!!.indices.map { brawlerOf(account = account, index = it, random = random) },
            receivedAt = receivedAt,
        )
    }

    private fun notFound(collectionPlayerId: Long) =
        PlayerPercentileMeasureAccount(
            collectionPlayerId = collectionPlayerId,
            result = CollectionPlayerSnapshotResult.NOT_FOUND,
            trophies = null,
            highestTrophies = null,
            expLevel = null,
            victories3vs3 = null,
            victoriesSolo = null,
            victoriesDuo = null,
            rankedSeasonId = null,
            rankedRank = null,
            rankedElo = null,
            highestSeasonRankedElo = null,
            brawlerIds = null,
            brawlerTrophies = null,
        )

    private fun emptyAccount(collectionPlayerId: Long) =
        PlayerPercentileMeasureAccount(
            collectionPlayerId = collectionPlayerId,
            result = CollectionPlayerSnapshotResult.FOUND,
            trophies = 0,
            highestTrophies = 0,
            expLevel = 1,
            victories3vs3 = 0,
            victoriesSolo = 0,
            victoriesDuo = 0,
            rankedSeasonId = 0,
            rankedRank = 1,
            rankedElo = 0,
            highestSeasonRankedElo = 0,
            brawlerIds = longArrayOf(FIRST_BRAWLER_ID),
            brawlerTrophies = intArrayOf(0),
        )

    private fun playedAccount(
        collectionPlayerId: Long,
        random: SplittableRandom,
    ): PlayerPercentileMeasureAccount {
        val brawlerCount = minOf(random.nextInt(60, 111), BRAWLER_TYPE_COUNT)
        // 앞 brawlerCount 자리만 섞어 고른다
        val order = IntArray(BRAWLER_TYPE_COUNT) { it }
        for (i in 0 until brawlerCount) {
            val j = random.nextInt(i, BRAWLER_TYPE_COUNT)
            val picked = order[j]
            order[j] = order[i]
            order[i] = picked
        }
        val brawlerIds = LongArray(brawlerCount) { FIRST_BRAWLER_ID + order[it] }
        val brawlerTrophies =
            IntArray(brawlerCount) {
                if (random.nextDouble() < 0.09) {
                    0
                } else {
                    val u = random.nextDouble()
                    (u * u * 3_300).toInt()
                }
            }
        val trophies = random.nextInt(0, 150_001)
        val ranked = random.nextDouble() < 0.3
        val rankedElo = if (ranked) random.nextInt(0, 12_001) else 0
        return PlayerPercentileMeasureAccount(
            collectionPlayerId = collectionPlayerId,
            result = CollectionPlayerSnapshotResult.FOUND,
            trophies = trophies,
            highestTrophies = trophies + random.nextInt(0, 5_001),
            expLevel = random.nextInt(2, 501),
            victories3vs3 = random.nextInt(0, 30_001),
            victoriesSolo = random.nextInt(0, 5_001),
            victoriesDuo = random.nextInt(0, 5_001),
            rankedSeasonId = if (ranked) RANKED_SEASON_ID else 0,
            rankedRank = if (ranked) rankOf(rankedElo) else 1,
            rankedElo = rankedElo,
            highestSeasonRankedElo = if (ranked) rankedElo + random.nextInt(0, 501) else 0,
            brawlerIds = brawlerIds,
            brawlerTrophies = brawlerTrophies,
        )
    }

    private fun rankOf(rankedElo: Int): Int = RANKS_BY_START_ELO_DESC.first { rankedElo >= it.value }.key

    private fun profileOf(account: PlayerPercentileMeasureAccount): CollectionPlayerSnapshotProfileEmbeddable {
        val rankName = RankedRank.of(account.rankedRank!!).name
        return CollectionPlayerSnapshotProfileEmbeddable(
            name = "측정 플레이어 ${account.collectionPlayerId}",
            nameColor = "0xffffffff",
            iconBrawlStarsId = 28_000_000L + account.collectionPlayerId % 500,
            trophies = account.trophies,
            highestTrophies = account.highestTrophies,
            expLevel = account.expLevel,
            expPoints = account.expLevel!! * 1_000,
            qualifiedFromChampionshipChallenge = false,
            victories3vs3 = account.victories3vs3,
            victoriesSolo = account.victoriesSolo,
            victoriesDuo = account.victoriesDuo,
            bestRoboRumbleTime = 0,
            bestTimeAsBigBrawler = 0,
            totalPrestigeLevel = 0,
            fame = 0,
            fameTierName = null,
            rankedSeasonId = account.rankedSeasonId,
            rankedRank = account.rankedRank,
            rankedRankName = rankName,
            rankedElo = account.rankedElo,
            highestSeasonRankedRank = account.rankedRank,
            highestSeasonRankedRankName = rankName,
            highestSeasonRankedElo = account.highestSeasonRankedElo,
            highestAllTimeRankedRank = account.rankedRank,
            highestAllTimeRankedRankName = rankName,
            highestAllTimeRankedElo = account.highestSeasonRankedElo,
            clubBrawlStarsTag = "#CLUB${account.collectionPlayerId % 1_000}",
            clubName = "측정 클럽",
        )
    }

    private fun brawlerOf(
        account: PlayerPercentileMeasureAccount,
        index: Int,
        random: SplittableRandom,
    ): CollectionPlayerSnapshotBrawler {
        val brawlerId = account.brawlerIds!![index]
        val brawlerIndex = brawlerId - FIRST_BRAWLER_ID
        val trophies = account.brawlerTrophies!![index]
        return CollectionPlayerSnapshotBrawler(
            brawlerBrawlStarsId = brawlerId,
            power = random.nextInt(1, 12),
            rank = random.nextInt(1, 52),
            trophies = trophies,
            highestTrophies = trophies + random.nextInt(0, 301),
            prestigeLevel = random.nextInt(0, 4),
            currentWinStreak = random.nextInt(0, 11),
            maxWinStreak = random.nextInt(0, 51),
            skinBrawlStarsId = 29_000_000L + brawlerIndex * 10 + random.nextInt(0, 10),
            buffyHyperCharge = random.nextBoolean(),
            buffyGadget = random.nextBoolean(),
            buffyStarPower = random.nextBoolean(),
            gadgetBrawlStarsIds = listOf(23_000_000L + brawlerIndex * 2, 23_000_001L + brawlerIndex * 2),
            starPowerBrawlStarsIds = listOf(23_100_000L + brawlerIndex * 2, 23_100_001L + brawlerIndex * 2),
            hyperChargeBrawlStarsIds = listOf(23_200_000L + brawlerIndex),
            gears =
                listOf(
                    CollectionPlayerSnapshotGear(brawlStarsId = 62_000_000L + random.nextInt(0, 20), level = 3),
                    CollectionPlayerSnapshotGear(brawlStarsId = 62_000_020L + random.nextInt(0, 20), level = 3),
                ),
        )
    }
}

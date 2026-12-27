package com.imstargg.api.config

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.statistics.domain.BrawlerEnemyResultStats
import com.imstargg.api.statistics.domain.BrawlerEnemyResultStatsItem
import com.imstargg.api.statistics.domain.BrawlerEventResultStats
import com.imstargg.api.statistics.domain.BrawlerEventResultStatsItem
import com.imstargg.api.statistics.domain.BrawlerPairResultStats
import com.imstargg.api.statistics.domain.BrawlerPairResultStatsItem
import com.imstargg.api.statistics.domain.BrawlerRankCount
import com.imstargg.api.statistics.domain.BrawlerResultCount
import com.imstargg.api.statistics.domain.BrawlerResultStats
import com.imstargg.api.statistics.domain.BrawlerResultStatsItem
import com.imstargg.api.statistics.domain.BrawlerTierScore
import com.imstargg.api.statistics.domain.BrawlerTrioResultStats
import com.imstargg.api.statistics.domain.BrawlerTrioResultStatsItem
import com.imstargg.api.statistics.domain.RankCount
import com.imstargg.api.statistics.domain.ResultCount
import com.imstargg.api.statistics.domain.StatsPatch
import com.imstargg.api.statistics.domain.StatsPatches
import com.imstargg.api.statistics.domain.StatsTier
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.data.redis.serializer.GenericJacksonJsonRedisSerializer
import tools.jackson.databind.jsontype.BasicPolymorphicTypeValidator
import tools.jackson.module.kotlin.KotlinModule
import java.time.Instant
import java.time.LocalDate

class CacheConfigSerializerTest {
    private val typeValidator =
        BasicPolymorphicTypeValidator
            .builder()
            .allowIfSubType("com.imstargg.")
            .allowIfSubType("java.util.")
            .allowIfSubType("java.time.")
            .allowIfSubType("kotlin.collections.")
            .build()

    private val sut =
        GenericJacksonJsonRedisSerializer
            .builder()
            .enableDefaultTyping(typeValidator)
            .customize { mapperBuilder ->
                mapperBuilder
                    .addModule(KotlinModule.Builder().build())
                    .setDefaultTyping(StatisticsTypeResolverBuilder(typeValidator))
            }.build()

    @Test
    fun `Kotlin data class List 직렬화 라운드트립`() {
        // given
        val original =
            listOf(
                BrawlerRankCount(
                    brawlerId = BrawlStarsId(16_000_000L),
                    rankCount = RankCount(counts = mapOf(1 to 10L, 2 to 5L)),
                ),
                BrawlerRankCount(
                    brawlerId = BrawlStarsId(16_000_001L),
                    rankCount = RankCount(counts = mapOf(3 to 7L, 4 to 2L)),
                ),
            )

        // when
        val bytes = sut.serialize(original)
        val deserialized = sut.deserialize(bytes)

        // then
        assertThat(deserialized).isEqualTo(original)
    }

    @Test
    fun `BrawlerResultCount List 직렬화 라운드트립`() {
        // given
        val original =
            listOf(
                BrawlerResultCount(
                    brawlerId = BrawlStarsId(16_000_000L),
                    resultCount = ResultCount(victoryCount = 10L, defeatCount = 5L, drawCount = 1L),
                    starPlayerCount = 3L,
                ),
            )

        // when
        val bytes = sut.serialize(original)
        val deserialized = sut.deserialize(bytes)

        // then
        assertThat(deserialized).isEqualTo(original)
    }

    @Test
    fun `빈 items 리스트를 가진 통계 객체 직렬화 라운드트립`() {
        // given
        val original = BrawlerResultStats(totalBattleCount = 0L, items = emptyList())

        // when
        val bytes = sut.serialize(original)
        val deserialized = sut.deserialize(bytes)

        // then
        assertThat(deserialized).isEqualTo(original)
    }

    @Test
    fun `BrawlerResultStats 직렬화 라운드트립 - 티어가 있는 항목과 없는 항목`() {
        // given
        val original =
            BrawlerResultStats(
                totalBattleCount = 1_200L,
                items =
                    listOf(
                        BrawlerResultStatsItem(
                            brawlerId = BrawlStarsId(16_000_000L),
                            battleCount = 480L,
                            pickRate = 0.4,
                            winRate = 0.55,
                            starPlayerRate = 0.18,
                            tierScore = BrawlerTierScore(value = 56, tier = StatsTier.A),
                            banRate = 0.35,
                        ),
                        BrawlerResultStatsItem(
                            brawlerId = BrawlStarsId(16_000_001L),
                            battleCount = 90L,
                            pickRate = 0.1,
                            winRate = 0.7,
                            starPlayerRate = 0.2,
                            tierScore = BrawlerTierScore(value = 66, tier = null),
                            banRate = null,
                        ),
                        BrawlerResultStatsItem(
                            brawlerId = BrawlStarsId(16_000_002L),
                            battleCount = 60L,
                            pickRate = 0.05,
                            winRate = 0.5,
                            starPlayerRate = 0.1,
                            tierScore = BrawlerTierScore(value = 50, tier = StatsTier.B),
                            banRate = 0.0,
                        ),
                    ),
            )

        // when
        val bytes = sut.serialize(original)
        val deserialized = sut.deserialize(bytes)

        // then
        assertThat(deserialized).isEqualTo(original)
    }

    @Test
    fun `BrawlerPairResultStats 직렬화 라운드트립`() {
        // given
        val original =
            BrawlerPairResultStats(
                items =
                    listOf(
                        BrawlerPairResultStatsItem(
                            brawlerId = BrawlStarsId(16_000_000L),
                            pairBrawlerId = BrawlStarsId(16_000_001L),
                            battleCount = 120L,
                            pickRate = 0.03,
                            winRate = 0.56,
                        ),
                    ),
            )

        // when
        val bytes = sut.serialize(original)
        val deserialized = sut.deserialize(bytes)

        // then
        assertThat(deserialized).isEqualTo(original)
    }

    @Test
    fun `BrawlerEventResultStats 직렬화 라운드트립`() {
        // given
        val original =
            BrawlerEventResultStats(
                items =
                    listOf(
                        BrawlerEventResultStatsItem(
                            eventId = BrawlStarsId(15_001_222L),
                            battleCount = 49_411L,
                            winRate = 0.497,
                        ),
                    ),
            )

        // when
        val bytes = sut.serialize(original)
        val deserialized = sut.deserialize(bytes)

        // then
        assertThat(deserialized).isEqualTo(original)
    }

    @Test
    fun `BrawlerEnemyResultStats 직렬화 라운드트립`() {
        // given
        val original =
            BrawlerEnemyResultStats(
                items =
                    listOf(
                        BrawlerEnemyResultStatsItem(
                            brawlerId = BrawlStarsId(16_000_000L),
                            enemyBrawlerId = BrawlStarsId(16_000_001L),
                            battleCount = 90L,
                            pickRate = 0.12,
                            winRate = 0.44,
                        ),
                    ),
            )

        // when
        val bytes = sut.serialize(original)
        val deserialized = sut.deserialize(bytes)

        // then
        assertThat(deserialized).isEqualTo(original)
    }

    @Test
    fun `BrawlerTrioResultStats 직렬화 라운드트립`() {
        // given - pairBrawlerIds 는 value class(BrawlStarsId) 목록이다
        val original =
            BrawlerTrioResultStats(
                items =
                    listOf(
                        BrawlerTrioResultStatsItem(
                            brawlerId = BrawlStarsId(16_000_000L),
                            pairBrawlerIds = listOf(BrawlStarsId(16_000_001L), BrawlStarsId(16_000_002L)),
                            battleCount = 60L,
                            pickRate = 0.001,
                            winRate = 0.6,
                        ),
                    ),
            )

        // when
        val bytes = sut.serialize(original)
        val deserialized = sut.deserialize(bytes)

        // then
        assertThat(deserialized).isEqualTo(original)
    }

    @Test
    fun `패치 목록이 캐시 직렬화를 왕복한다`() {
        // given
        val original =
            StatsPatches(
                listOf(
                    StatsPatch(
                        id = 2,
                        patchDate = LocalDate.of(2026, 11, 11),
                        lastBattleAt = Instant.parse("2026-11-20T00:10:00Z"),
                    ),
                ),
            )

        // when
        val bytes = sut.serialize(original)
        val deserialized = sut.deserialize(bytes)

        // then
        assertThat(deserialized).isEqualTo(original)
    }
}

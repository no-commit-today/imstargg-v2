package com.imstargg.batch.brawlstars.implement.profile

import com.imstargg.CoreBatchContextTest
import com.imstargg.core.enums.ClubStatus
import com.imstargg.core.enums.Country
import com.imstargg.core.enums.PlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.RankingPlayerEmbeddable
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.BrawlerRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.BrawlerRankingJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.ClubRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.ClubRankingJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.PlayerRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.PlayerRankingJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.BrawlerRankingEntityFixture.Companion.aBrawlerRankingEntity
import com.imstargg.infrastructure.db.core.test.fixture.BrawlerRankingItemEntityFixture.Companion.aBrawlerRankingItemEntity
import com.imstargg.infrastructure.db.core.test.fixture.ClubEntityFixture.Companion.aClubEntity
import com.imstargg.infrastructure.db.core.test.fixture.ClubRankingEntityFixture.Companion.aClubRankingEntity
import com.imstargg.infrastructure.db.core.test.fixture.ClubRankingItemEntityFixture.Companion.aClubRankingItemEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerEntityFixture.Companion.aPlayerEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerRankingEntityFixture.Companion.aPlayerRankingEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerRankingItemEntityFixture.Companion.aPlayerRankingItemEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerRankingItemEntityFixture.Companion.defaultRankingPlayerEmbeddable
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import java.time.Instant
import java.time.temporal.ChronoUnit

class RankingProfileTargetReaderTest(
    private val sut: RankingProfileTargetReader,
    private val playerRankingJpaRepository: PlayerRankingJpaRepository,
    private val playerRankingItemJpaRepository: PlayerRankingItemJpaRepository,
    private val brawlerRankingJpaRepository: BrawlerRankingJpaRepository,
    private val brawlerRankingItemJpaRepository: BrawlerRankingItemJpaRepository,
    private val clubRankingJpaRepository: ClubRankingJpaRepository,
    private val clubRankingItemJpaRepository: ClubRankingItemJpaRepository,
    private val playerJpaRepository: PlayerJpaRepository,
    private val clubJpaRepository: ClubJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `플레이어 랭킹, 글로벌 브롤러 랭킹, 다른 국가의 브롤러 랭킹 순서로 순위가 높은 것부터 한 번씩 준다`() {
        // given
        savePlayerRanking(country = Country.KOREA, tags = listOf("#P1", "#P2"))
        saveBrawlerRanking(country = Country.KOREA, brawlerId = 16000000, tags = listOf("#K1", "#K2"))
        saveBrawlerRanking(country = Country.GLOBAL, brawlerId = 16000000, tags = listOf("#G1", "#G2"))
        saveBrawlerRanking(country = Country.GLOBAL, brawlerId = 16000001, tags = listOf("#G3", "#P1"))

        // when
        val result = sut.readPlayerTags()

        // then
        assertThat(result).containsExactly("#P1", "#P2", "#G1", "#G3", "#G2", "#K1", "#K2")
    }

    @Test
    fun `클럽은 국가 차례로 순위가 높은 것부터 한 번씩 준다`() {
        // given
        saveClubRanking(country = Country.KOREA, tags = listOf("#C3", "#C1"))
        saveClubRanking(country = Country.GLOBAL, tags = listOf("#C1", "#C2"))

        // when
        val result = sut.readClubTags()

        // then
        assertThat(result).containsExactly("#C1", "#C2", "#C3")
    }

    @Test
    fun `가장 최근에 수집한 랭킹만 본다`() {
        // given
        val next = T0.plus(30, ChronoUnit.MINUTES)
        savePlayerRanking(country = Country.KOREA, tags = listOf("#NEW_P"), collectedAt = next)
        savePlayerRanking(country = Country.KOREA, tags = listOf("#OLD_P"), collectedAt = T0)
        saveBrawlerRanking(country = Country.KOREA, brawlerId = 16000000, tags = listOf("#NEW_B"), collectedAt = next)
        saveBrawlerRanking(country = Country.KOREA, brawlerId = 16000000, tags = listOf("#OLD_B"), collectedAt = T0)
        saveClubRanking(country = Country.KOREA, tags = listOf("#NEW_C"), collectedAt = next)
        saveClubRanking(country = Country.KOREA, tags = listOf("#OLD_C"), collectedAt = T0)

        // when
        val playerTags = sut.readPlayerTags()
        val clubTags = sut.readClubTags()

        // then
        assertThat(playerTags).containsExactly("#NEW_P", "#NEW_B")
        assertThat(clubTags).containsExactly("#NEW_C")
    }

    @Test
    fun `이미 저장된 태그는 삭제 상태여도 뺀다`() {
        // given
        savePlayerRanking(country = Country.KOREA, tags = listOf("#ACTIVE", "#DELETED", "#NONE"))
        saveClubRanking(country = Country.KOREA, tags = listOf("#ACTIVE", "#DELETED", "#NONE"))
        playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#ACTIVE").build())
        playerJpaRepository.save(
            aPlayerEntity().withBrawlStarsTag("#DELETED").withStatus(PlayerStatus.DELETED).build(),
        )
        clubJpaRepository.save(aClubEntity().withBrawlStarsTag("#ACTIVE").build())
        clubJpaRepository.save(aClubEntity().withBrawlStarsTag("#DELETED").withStatus(ClubStatus.DELETED).build())

        // when
        val playerTags = sut.readPlayerTags()
        val clubTags = sut.readClubTags()

        // then
        assertThat(playerTags).containsExactly("#NONE")
        assertThat(clubTags).containsExactly("#NONE")
    }

    @Test
    fun `랭킹이 하나도 없으면 빈 목록이다`() {
        assertThat(sut.readPlayerTags()).isEmpty()
        assertThat(sut.readClubTags()).isEmpty()
    }

    private fun savePlayerRanking(
        country: Country,
        tags: List<String>,
        collectedAt: Instant = T0,
    ) {
        val ranking =
            playerRankingJpaRepository.save(
                aPlayerRankingEntity().withCountry(country).withCollectedAt(collectedAt).build(),
            )
        playerRankingItemJpaRepository.saveAll(
            tags.mapIndexed { index, tag ->
                aPlayerRankingItemEntity()
                    .withPlayerRanking(ranking)
                    .withRank(index + 1)
                    .withPlayer(rankingPlayer(tag))
                    .build()
            },
        )
    }

    private fun saveBrawlerRanking(
        country: Country,
        brawlerId: Long,
        tags: List<String>,
        collectedAt: Instant = T0,
    ) {
        val ranking =
            brawlerRankingJpaRepository.save(
                aBrawlerRankingEntity()
                    .withCountry(country)
                    .withBrawlerBrawlStarsId(brawlerId)
                    .withCollectedAt(collectedAt)
                    .build(),
            )
        brawlerRankingItemJpaRepository.saveAll(
            tags.mapIndexed { index, tag ->
                aBrawlerRankingItemEntity()
                    .withBrawlerRanking(ranking)
                    .withRank(index + 1)
                    .withPlayer(rankingPlayer(tag))
                    .build()
            },
        )
    }

    private fun saveClubRanking(
        country: Country,
        tags: List<String>,
        collectedAt: Instant = T0,
    ) {
        val ranking =
            clubRankingJpaRepository.save(
                aClubRankingEntity().withCountry(country).withCollectedAt(collectedAt).build(),
            )
        clubRankingItemJpaRepository.saveAll(
            tags.mapIndexed { index, tag ->
                aClubRankingItemEntity()
                    .withClubRanking(ranking)
                    .withRank(index + 1)
                    .withBrawlStarsTag(tag)
                    .build()
            },
        )
    }

    private fun rankingPlayer(tag: String): RankingPlayerEmbeddable = defaultRankingPlayerEmbeddable().copy(brawlStarsTag = tag)

    private companion object {
        val T0: Instant = Instant.parse("2026-12-27T00:00:00Z")
    }
}

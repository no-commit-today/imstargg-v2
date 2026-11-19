package com.imstargg.core.application.brawlstars

import com.imstargg.CoreApiContextTest
import com.imstargg.core.config.CacheNames
import com.imstargg.core.domain.OffsetLimit
import com.imstargg.core.domain.brawlstars.BrawlStarsId
import com.imstargg.core.domain.brawlstars.BrawlStarsTag
import com.imstargg.core.enums.Country
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubMemberJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.RankingEntityPlayer
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.BrawlerRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.BrawlerRankingJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.ClubRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.ClubRankingJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.PlayerRankingItemJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.ranking.repository.PlayerRankingJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.BrawlerRankingEntityFixture.Companion.aBrawlerRankingEntity
import com.imstargg.infrastructure.db.core.test.fixture.BrawlerRankingItemEntityFixture.Companion.aBrawlerRankingItemEntity
import com.imstargg.infrastructure.db.core.test.fixture.ClubEntityFixture.Companion.aClubEntity
import com.imstargg.infrastructure.db.core.test.fixture.ClubMemberEntityFixture.Companion.aClubMemberEntity
import com.imstargg.infrastructure.db.core.test.fixture.ClubRankingEntityFixture.Companion.aClubRankingEntity
import com.imstargg.infrastructure.db.core.test.fixture.ClubRankingItemEntityFixture.Companion.aClubRankingItemEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerEntityFixture.Companion.aPlayerEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerRankingEntityFixture.Companion.aPlayerRankingEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerRankingItemEntityFixture.Companion.aPlayerRankingItemEntity
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.cache.CacheManager

/**
 * 등록된 플레이어 아이콘과 클럽 배지의 주소가 플레이어·클럽·랭킹 조회에 실리는지 본다.
 * 주소 표가 캐시에 남으면 다른 테스트 클래스에 새므로 앞뒤로 비운다.
 */
class IconAndBadgeImageUrlTest(
    private val playerRepository: PlayerRepository,
    private val clubRepository: ClubRepository,
    private val rankingRepository: RankingRepository,
    private val playerJpaRepository: PlayerJpaRepository,
    private val clubJpaRepository: ClubJpaRepository,
    private val clubMemberJpaRepository: ClubMemberJpaRepository,
    private val playerRankingJpaRepository: PlayerRankingJpaRepository,
    private val playerRankingItemJpaRepository: PlayerRankingItemJpaRepository,
    private val brawlerRankingJpaRepository: BrawlerRankingJpaRepository,
    private val brawlerRankingItemJpaRepository: BrawlerRankingItemJpaRepository,
    private val clubRankingJpaRepository: ClubRankingJpaRepository,
    private val clubRankingItemJpaRepository: ClubRankingItemJpaRepository,
    private val imageJpaRepository: BrawlStarsImageJpaRepository,
    private val cacheManager: CacheManager,
    private val cleanUp: CleanUp,
) : CoreApiContextTest() {
    @BeforeEach
    fun setUp() {
        cleanUp.all()
        clearCache()
    }

    @AfterEach
    fun tearDown() {
        clearCache()
    }

    @Test
    fun `플레이어 조회는 등록된 아이콘의 주소를 싣고 없으면 null 이다`() {
        // given
        register(BrawlStarsImageType.PLAYER_ICON, 28000001L)
        savePlayer("#AAA1", "alpha1", 28000001L)
        savePlayer("#AAA2", "alpha2", 28000002L)

        // when
        val registered = playerRepository.find(BrawlStarsTag("#AAA1"))
        val unregistered = playerRepository.find(BrawlStarsTag("#AAA2"))

        // then
        assertThat(registered?.iconImageUrl).isEqualTo(iconUrl(28000001L))
        assertThat(unregistered?.iconImageUrl).isNull()
    }

    @Test
    fun `플레이어 검색은 플레이어마다 맞는 주소를 싣는다`() {
        // given
        register(BrawlStarsImageType.PLAYER_ICON, 28000001L)
        savePlayer("#AAA1", "alpha1", 28000001L)
        savePlayer("#AAA2", "alpha2", 28000002L)

        // when
        val byName = playerRepository.searchByName("alpha", OffsetLimit(offset = 0, limit = 10))
        val byTag = playerRepository.searchByTag(BrawlStarsTag("#AAA"), OffsetLimit(offset = 0, limit = 10))

        // then
        assertThat(byName.content.associate { it.tag.value to it.iconImageUrl })
            .containsExactlyInAnyOrderEntriesOf(mapOf("#AAA1" to iconUrl(28000001L), "#AAA2" to null))
        assertThat(byTag.content.associate { it.tag.value to it.iconImageUrl })
            .containsExactlyInAnyOrderEntriesOf(mapOf("#AAA1" to iconUrl(28000001L), "#AAA2" to null))
    }

    @Test
    fun `클럽 조회는 배지 주소와 멤버의 아이콘 주소를 싣는다`() {
        // given
        register(BrawlStarsImageType.CLUB_BADGE, 8000001L)
        register(BrawlStarsImageType.PLAYER_ICON, 28000001L)
        saveClub("#CCC1", "club1", 8000001L, members = listOf("#AAA1" to 28000001L, "#AAA2" to 28000002L))

        // when
        val club = clubRepository.find(BrawlStarsTag("#CCC1"))

        // then
        assertThat(club?.badgeImageUrl).isEqualTo(badgeUrl(8000001L))
        assertThat(club?.members?.associate { it.tag.value to it.iconImageUrl })
            .containsExactlyInAnyOrderEntriesOf(mapOf("#AAA1" to iconUrl(28000001L), "#AAA2" to null))
    }

    @Test
    fun `클럽 검색은 클럽마다 맞는 배지 주소를 싣는다`() {
        // given
        register(BrawlStarsImageType.CLUB_BADGE, 8000001L)
        register(BrawlStarsImageType.PLAYER_ICON, 28000001L)
        saveClub("#CCC1", "club1", 8000001L, members = listOf("#AAA1" to 28000001L))
        saveClub("#CCC2", "club2", 8000002L, members = emptyList())

        // when
        val byName = clubRepository.searchByName("club", OffsetLimit(offset = 0, limit = 10))
        val byTag = clubRepository.searchByTag(BrawlStarsTag("#CCC"), OffsetLimit(offset = 0, limit = 10))

        // then
        assertThat(byName.content.associate { it.tag.value to it.badgeImageUrl })
            .containsExactlyInAnyOrderEntriesOf(mapOf("#CCC1" to badgeUrl(8000001L), "#CCC2" to null))
        assertThat(byTag.content.associate { it.tag.value to it.badgeImageUrl })
            .containsExactlyInAnyOrderEntriesOf(mapOf("#CCC1" to badgeUrl(8000001L), "#CCC2" to null))
        assertThat(
            byName.content
                .first { it.tag.value == "#CCC1" }
                .members
                .single()
                .iconImageUrl,
        ).isEqualTo(iconUrl(28000001L))
    }

    @Test
    fun `플레이어 랭킹은 항목의 아이콘 주소를 싣는다`() {
        // given
        register(BrawlStarsImageType.PLAYER_ICON, 28000001L)
        val ranking = playerRankingJpaRepository.save(aPlayerRankingEntity().withCountry(Country.GLOBAL).build())
        listOf("#AAA1" to 28000001L, "#AAA2" to 28000002L).forEachIndexed { index, (tag, iconId) ->
            playerRankingItemJpaRepository.save(
                aPlayerRankingItemEntity()
                    .withPlayerRanking(ranking)
                    .withRank(index + 1)
                    .withPlayer(rankingPlayer(tag, iconId))
                    .build(),
            )
        }

        // when
        val result = rankingRepository.findPlayerRankings(Country.GLOBAL)

        // then
        assertThat(result.associate { it.player.tag.value to it.player.iconImageUrl })
            .containsExactlyInAnyOrderEntriesOf(mapOf("#AAA1" to iconUrl(28000001L), "#AAA2" to null))
    }

    @Test
    fun `브롤러 랭킹은 항목의 아이콘 주소를 싣는다`() {
        // given
        register(BrawlStarsImageType.PLAYER_ICON, 28000001L)
        val ranking =
            brawlerRankingJpaRepository.save(
                aBrawlerRankingEntity()
                    .withCountry(Country.GLOBAL)
                    .withBrawlerBrawlStarsId(16000000L)
                    .build(),
            )
        listOf("#AAA1" to 28000001L, "#AAA2" to 28000002L).forEachIndexed { index, (tag, iconId) ->
            brawlerRankingItemJpaRepository.save(
                aBrawlerRankingItemEntity()
                    .withBrawlerRanking(ranking)
                    .withRank(index + 1)
                    .withPlayer(rankingPlayer(tag, iconId))
                    .build(),
            )
        }

        // when
        val result = rankingRepository.findBrawlerRankings(Country.GLOBAL, BrawlStarsId(16000000L))

        // then
        assertThat(result.associate { it.player.tag.value to it.player.iconImageUrl })
            .containsExactlyInAnyOrderEntriesOf(mapOf("#AAA1" to iconUrl(28000001L), "#AAA2" to null))
    }

    @Test
    fun `클럽 랭킹은 배지 주소를 싣는다`() {
        // given
        register(BrawlStarsImageType.CLUB_BADGE, 8000001L)
        val ranking = clubRankingJpaRepository.save(aClubRankingEntity().withCountry(Country.GLOBAL).build())
        listOf("#CCC1" to 8000001L, "#CCC2" to 8000002L).forEachIndexed { index, (tag, badgeId) ->
            clubRankingItemJpaRepository.save(
                aClubRankingItemEntity()
                    .withClubRanking(ranking)
                    .withRank(index + 1)
                    .withBrawlStarsTag(tag)
                    .withBadgeBrawlStarsId(badgeId)
                    .build(),
            )
        }

        // when
        val result = rankingRepository.findClubRankings(Country.GLOBAL)

        // then
        assertThat(result.associate { it.tag.value to it.badgeImageUrl })
            .containsExactlyInAnyOrderEntriesOf(mapOf("#CCC1" to badgeUrl(8000001L), "#CCC2" to null))
    }

    @Test
    fun `같은 id 가 다른 유형으로만 등록돼 있으면 null 이다`() {
        // given
        register(BrawlStarsImageType.GADGET, 28000001L)
        register(BrawlStarsImageType.PLAYER_ICON, 8000001L)
        savePlayer("#AAA1", "alpha1", 28000001L)
        saveClub("#CCC1", "club1", 8000001L, members = emptyList())

        // when
        val player = playerRepository.find(BrawlStarsTag("#AAA1"))
        val club = clubRepository.find(BrawlStarsTag("#CCC1"))

        // then
        assertThat(player?.iconImageUrl).isNull()
        assertThat(club?.badgeImageUrl).isNull()
    }

    private fun clearCache() {
        cacheManager.getCache(CacheNames.BRAWLSTARS_IMAGE)?.clear()
    }

    private fun iconUrl(id: Long) = "http://localhost:4566/imstargg-images-local/player/icon/$id.png"

    private fun badgeUrl(id: Long) = "http://localhost:4566/imstargg-images-local/club/badge/$id.png"

    private fun register(
        type: BrawlStarsImageType,
        brawlStarsId: Long,
    ) {
        imageJpaRepository.save(
            BrawlStarsImageEntity(
                type = type,
                brawlStarsId = brawlStarsId,
                storedName = BrawlStarsImageEntity.storedName(type, brawlStarsId, "png"),
            ),
        )
    }

    private fun savePlayer(
        tag: String,
        name: String,
        iconId: Long,
    ) {
        playerJpaRepository.save(
            aPlayerEntity()
                .withBrawlStarsTag(tag)
                .withName(name)
                .withIconBrawlStarsId(iconId)
                .build(),
        )
    }

    private fun saveClub(
        tag: String,
        name: String,
        badgeId: Long,
        members: List<Pair<String, Long>>,
    ) {
        val club =
            clubJpaRepository.save(
                aClubEntity()
                    .withBrawlStarsTag(tag)
                    .withName(name)
                    .withBadgeBrawlStarsId(badgeId)
                    .build(),
            )
        members.forEach { (memberTag, iconId) ->
            clubMemberJpaRepository.save(
                aClubMemberEntity()
                    .withClub(club)
                    .withBrawlStarsTag(memberTag)
                    .withIconBrawlStarsId(iconId)
                    .build(),
            )
        }
    }

    private fun rankingPlayer(
        tag: String,
        iconId: Long,
    ) = RankingEntityPlayer(
        brawlStarsTag = tag,
        name = "alpha",
        nameColor = null,
        iconBrawlStarsId = iconId,
        clubName = "",
    )
}

package com.imstargg.api.brawlstars.application

import com.imstargg.CoreApiContextTest
import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.brawlstars.domain.player.PlayerSearch
import com.imstargg.api.support.OffsetLimit
import com.imstargg.core.enums.PlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerBrawlerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.PlayerBrawlerEntityFixture.Companion.aPlayerBrawlerEntity
import com.imstargg.infrastructure.db.core.test.fixture.PlayerEntityFixture.Companion.aPlayerEntity
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Nested
import org.junit.jupiter.api.Test

class PlayerServiceTest(
    private val sut: PlayerService,
    private val cleanUp: CleanUp,
    private val playerJpaRepository: PlayerJpaRepository,
    private val playerBrawlerJpaRepository: PlayerBrawlerJpaRepository,
) : CoreApiContextTest() {
    @BeforeEach
    fun setUp() {
        cleanUp.all()
    }

    @Nested
    inner class Search {
        @Test
        fun `# 으로 시작하는 정상 태그 query 는 해당 플레이어 단건 Slice 를 반환한다`() {
            // given
            playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#ABC").withName("야옹이").build())
            playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#XYZ").withName("멍멍이").build())

            // when
            val result = sut.search(PlayerSearch.of("#ABC"), OffsetLimit(offset = 0, limit = 20))

            // then
            assertThat(result.content).hasSize(1)
            assertThat(result.content[0].tag.value).isEqualTo("#ABC")
            assertThat(result.hasNext).isFalse()
        }

        @Test
        fun `# 으로 시작하는 미존재 태그 query 는 빈 Slice 가 반환된다`() {
            // when
            val result = sut.search(PlayerSearch.of("#NONE"), OffsetLimit(offset = 0, limit = 20))

            // then
            assertThat(result.content).isEmpty()
            assertThat(result.hasNext).isFalse()
        }

        @Test
        fun `이름 query 는 trim 된 prefix 로 검색되어 매칭되는 플레이어들이 반환된다`() {
            // given
            playerJpaRepository.save(
                aPlayerEntity()
                    .withBrawlStarsTag("#A")
                    .withName("야옹이")
                    .withTrophies(100)
                    .build(),
            )
            playerJpaRepository.save(
                aPlayerEntity()
                    .withBrawlStarsTag("#B")
                    .withName("야옹이친구")
                    .withTrophies(200)
                    .build(),
            )
            playerJpaRepository.save(
                aPlayerEntity()
                    .withBrawlStarsTag("#C")
                    .withName("멍멍이")
                    .withTrophies(300)
                    .build(),
            )

            // when
            val result = sut.search(PlayerSearch.of("  야옹이  "), OffsetLimit(offset = 0, limit = 20))

            // then
            assertThat(result.content)
                .extracting<String> { it.tag.value }
                .containsExactlyInAnyOrder("#A", "#B")
            assertThat(result.hasNext).isFalse()
        }
    }

    @Nested
    inner class IsDeleted {
        @Test
        fun `DELETED 플레이어면 true 를 반환한다`() {
            // given
            playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#PDEL").withStatus(PlayerStatus.DELETED).build())

            // when
            val result = sut.isDeleted(BrawlStarsTag("#PDEL"))

            // then
            assertThat(result).isTrue()
        }

        @Test
        fun `ACTIVE 플레이어면 false 를 반환한다`() {
            // given
            playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#PACT").build())

            // when
            val result = sut.isDeleted(BrawlStarsTag("#PACT"))

            // then
            assertThat(result).isFalse()
        }

        @Test
        fun `없는 플레이어면 false 를 반환한다`() {
            // when
            val result = sut.isDeleted(BrawlStarsTag("#PNONE"))

            // then
            assertThat(result).isFalse()
        }
    }

    @Nested
    inner class Find {
        @Test
        fun `find 는 없는 플레이어에 null 을 돌려준다`() {
            // when
            val result = sut.find(BrawlStarsTag("#NONE"))

            // then
            assertThat(result).isNull()
        }

        @Test
        fun `find 는 삭제된 플레이어도 돌려준다`() {
            // given
            playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#GONE").withStatus(PlayerStatus.DELETED).build())

            // when
            val result = sut.find(BrawlStarsTag("#GONE"))

            // then
            assertThat(result?.tag).isEqualTo(BrawlStarsTag("#GONE"))
        }
    }

    @Nested
    inner class GetPlayerBrawlerTrophies {
        @Test
        fun `보유 브롤러의 트로피를 브롤러 ID 로 돌려준다 - 등록되지 않은 브롤러도 든다`() {
            // given
            val player = playerJpaRepository.save(aPlayerEntity().withBrawlStarsTag("#ME").build())
            playerBrawlerJpaRepository.save(
                aPlayerBrawlerEntity()
                    .withPlayer(player)
                    .withBrawlerBrawlStarsId(16000000L)
                    .withTrophies(1234)
                    .build(),
            )
            playerBrawlerJpaRepository.save(
                aPlayerBrawlerEntity()
                    .withPlayer(player)
                    .withBrawlerBrawlStarsId(16999999L)
                    .withTrophies(7)
                    .build(),
            )

            // when
            val result = sut.getPlayerBrawlerTrophies(BrawlStarsTag("#ME"))

            // then
            assertThat(result).containsExactlyInAnyOrderEntriesOf(
                mapOf(BrawlStarsId(16000000L) to 1234, BrawlStarsId(16999999L) to 7),
            )
        }

        @Test
        fun `없는 플레이어의 보유 브롤러 트로피는 빈 묶음이다`() {
            // when
            val result = sut.getPlayerBrawlerTrophies(BrawlStarsTag("#NONE"))

            // then
            assertThat(result).isEmpty()
        }
    }
}

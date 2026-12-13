package com.imstargg.batch.statistics.implement.percentile

import com.imstargg.core.enums.CollectionPlayerSnapshotResult
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerSnapshotEntity
import com.imstargg.infrastructure.db.core.statistics.percentile.PlayerPercentileValueRow
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerSnapshotEntityFixture.Companion.aBrawler
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerSnapshotEntityFixture.Companion.aCollectionPlayerSnapshotEntity
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerSnapshotEntityFixture.Companion.aProfile
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.Instant

class PlayerPercentileValueMapperTest {
    private val receivedAt = Instant.parse("2026-12-11T01:02:03Z")

    @Test
    fun `스냅샷의 값을 같은 이름의 열로 옮긴다`() {
        // given
        val snapshot =
            aCollectionPlayerSnapshotEntity()
                .withCollectionPlayerId(7L)
                .withReceivedAt(receivedAt)
                .withProfile(
                    aProfile().copy(
                        trophies = 101,
                        highestTrophies = 102,
                        expLevel = 103,
                        victories3vs3 = 104,
                        victoriesSolo = 105,
                        victoriesDuo = 106,
                        rankedSeasonId = 107,
                        rankedRank = 108,
                        rankedElo = 109,
                        highestSeasonRankedElo = 110,
                    ),
                ).withBrawlers(listOf(aBrawler(16000000L).copy(trophies = 111)))
                .build()

        // when
        val row = PlayerPercentileValueMapper.toRow(snapshot)

        // then
        assertThat(row).isEqualTo(
            PlayerPercentileValueRow(
                collectionPlayerId = 7L,
                receivedAt = receivedAt,
                result = CollectionPlayerSnapshotResult.FOUND,
                trophies = 101,
                highestTrophies = 102,
                expLevel = 103,
                brawlerCount = 1,
                victories3vs3 = 104,
                victoriesSolo = 105,
                victoriesDuo = 106,
                rankedSeasonId = 107,
                rankedRank = 108,
                rankedElo = 109,
                highestSeasonRankedElo = 110,
                brawlerTrophies = mapOf(16000000L to 111),
            ),
        )
    }

    @Test
    fun `브롤러 묶음에서 트로피만 뽑는다`() {
        // given
        val snapshot =
            aCollectionPlayerSnapshotEntity()
                .withBrawlers(
                    listOf(
                        aBrawler(16000000L).copy(trophies = 500, highestTrophies = 900),
                        aBrawler(16000001L).copy(trophies = 1200, highestTrophies = 1300),
                        aBrawler(16000002L).copy(trophies = 30, highestTrophies = 40),
                    ),
                ).build()

        // when
        val row = PlayerPercentileValueMapper.toRow(snapshot)

        // then
        assertThat(row.brawlerTrophies)
            .containsExactlyInAnyOrderEntriesOf(mapOf(16000000L to 500, 16000001L to 1200, 16000002L to 30))
        assertThat(row.brawlerCount).isEqualTo(3)
    }

    @Test
    fun `가진 채 0 인 브롤러가 0 으로 남는다`() {
        // given
        val snapshot =
            aCollectionPlayerSnapshotEntity()
                .withBrawlers(listOf(aBrawler(16000000L).copy(trophies = 0), aBrawler(16000001L).copy(trophies = 10)))
                .build()

        // when
        val row = PlayerPercentileValueMapper.toRow(snapshot)

        // then
        assertThat(row.brawlerTrophies).containsEntry(16000000L, 0)
        assertThat(row.brawlerCount).isEqualTo(2)
    }

    @Test
    fun `값이 없는 스냅샷은 값 없이 결과만 옮긴다`() {
        // given
        val snapshot = CollectionPlayerSnapshotEntity.notFound(collectionPlayerId = 7L, receivedAt = receivedAt)

        // when
        val row = PlayerPercentileValueMapper.toRow(snapshot)

        // then
        assertThat(row).isEqualTo(
            PlayerPercentileValueRow(
                collectionPlayerId = 7L,
                receivedAt = receivedAt,
                result = CollectionPlayerSnapshotResult.NOT_FOUND,
                trophies = null,
                highestTrophies = null,
                expLevel = null,
                brawlerCount = null,
                victories3vs3 = null,
                victoriesSolo = null,
                victoriesDuo = null,
                rankedSeasonId = null,
                rankedRank = null,
                rankedElo = null,
                highestSeasonRankedElo = null,
                brawlerTrophies = null,
            ),
        )
    }

    @Test
    fun `없는 태그로 바뀐 스냅샷은 남은 값과 결과를 옮긴다`() {
        // given
        val notFoundAt = receivedAt.plusSeconds(3600)
        val snapshot =
            aCollectionPlayerSnapshotEntity()
                .withReceivedAt(receivedAt)
                .withBrawlers(listOf(aBrawler(16000000L).copy(trophies = 800)))
                .build()
        snapshot.markNotFound(notFoundAt)

        // when
        val row = PlayerPercentileValueMapper.toRow(snapshot)

        // then
        assertThat(row.result).isEqualTo(CollectionPlayerSnapshotResult.NOT_FOUND)
        assertThat(row.receivedAt).isEqualTo(notFoundAt)
        assertThat(row.trophies).isEqualTo(aProfile().trophies)
        assertThat(row.brawlerCount).isEqualTo(1)
        assertThat(row.brawlerTrophies).isEqualTo(mapOf(16000000L to 800))
    }
}

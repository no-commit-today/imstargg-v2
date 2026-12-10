package com.imstargg.batch.brawlstars.implement.collection

import com.imstargg.CoreBatchContextTest
import com.imstargg.batch.brawlstars.implement.collection.CollectionBattleTestSupport.TeamsStorage
import com.imstargg.core.enums.CollectionPlayerStatus
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionBattleTeamPlayerJdbcRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionRankBattleJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionResultBattleJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import com.imstargg.infrastructure.db.core.test.fixture.CollectionPlayerEntityFixture.Companion.aCollectionPlayerEntity
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.batch.infrastructure.item.Chunk

class CollectionPlayerSyncJobItemWriterTest(
    private val collectionPlayerJpaRepository: CollectionPlayerJpaRepository,
    private val resultBattleJpaRepository: CollectionResultBattleJpaRepository,
    rankBattleJpaRepository: CollectionRankBattleJpaRepository,
    teamPlayerRepository: CollectionBattleTeamPlayerJdbcRepository,
    private val tagReader: CollectionBattlePlayerTagReader,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    private val support = CollectionBattleTestSupport(resultBattleJpaRepository, rankBattleJpaRepository, teamPlayerRepository)
    private var tagReadCount = 0
    private val sut =
        CollectionPlayerSyncJobItemWriter<CollectionResultBattleEntity>(collectionPlayerJpaRepository) { battles ->
            tagReadCount++
            tagReader.resultTagsOf(battles)
        }

    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `표시된 태그를 다시 만나도 새로 넣지 않고 상태를 유지한다`() {
        // given
        collectionPlayerJpaRepository.save(
            aCollectionPlayerEntity()
                .withBrawlStarsTag("#A")
                .withStatus(CollectionPlayerStatus.BATTLE_LOG_UNAVAILABLE)
                .build(),
        )
        val battle = support.saveResultBattle("k1", listOf(listOf("#A", "#B")), TeamsStorage.ROWS)

        // when
        sut.write(Chunk(headersOf(battle)))

        // then
        assertThat(collectionPlayerJpaRepository.count()).isEqualTo(2)
        val statusByTag =
            collectionPlayerJpaRepository
                .findAllByBrawlStarsTagIn(listOf("#A", "#B"))
                .associate { it.brawlStarsTag to it.status }
        assertThat(statusByTag["#A"]).isEqualTo(CollectionPlayerStatus.BATTLE_LOG_UNAVAILABLE)
        assertThat(statusByTag["#B"]).isEqualTo(CollectionPlayerStatus.ACTIVE)
    }

    @Test
    fun `팀원 행으로 저장된 전투의 태그도 등록한다`() {
        val tags = listOf("#AAA1", "#AAA2", "#AAA3", "#BBB1", "#BBB2", "#BBB3")
        val battle = support.saveResultBattle("k1", tags.chunked(3), TeamsStorage.ROWS)

        sut.write(Chunk(headersOf(battle)))

        assertThat(registeredTags()).containsExactlyInAnyOrderElementsOf(tags)
    }

    @Test
    fun `문서 행과 팀원 행이 섞인 묶음의 태그를 모두 등록한다`() {
        val documentTags = listOf("#AAA1", "#AAA2", "#AAA3", "#BBB1", "#BBB2", "#BBB3")
        val rowTags = listOf("#CCC1", "#CCC2", "#CCC3", "#DDD1", "#DDD2", "#DDD3")
        val document = support.saveResultBattle("k1", documentTags.chunked(3), TeamsStorage.DOCUMENT)
        val rows = support.saveResultBattle("k2", rowTags.chunked(3), TeamsStorage.ROWS)

        sut.write(Chunk(headersOf(document, rows)))

        assertThat(registeredTags()).containsExactlyInAnyOrderElementsOf(documentTags + rowTags)
        assertThat(tagReadCount).isEqualTo(1)
    }

    private fun headersOf(vararg battles: CollectionResultBattleEntity): List<CollectionResultBattleEntity> {
        val byId = resultBattleJpaRepository.findAllById(battles.map { it.id!! }).associateBy { it.id }
        return battles.map { byId.getValue(it.id) }
    }

    private fun registeredTags(): List<String> = collectionPlayerJpaRepository.findAll().map { it.brawlStarsTag }
}

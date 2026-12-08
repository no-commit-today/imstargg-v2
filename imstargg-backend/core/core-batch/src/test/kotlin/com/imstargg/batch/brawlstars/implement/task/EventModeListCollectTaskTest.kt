package com.imstargg.batch.brawlstars.implement.task

import com.imstargg.CoreBatchContextTest
import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.client.brawlstars.response.EventTypeResponse
import com.imstargg.client.brawlstars.response.ListResponse
import com.imstargg.infrastructure.db.core.brawlstars.event.BrawlStarsApiEventModeEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BrawlStarsApiEventModeJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import io.mockk.every
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import java.time.Instant

class EventModeListCollectTaskTest(
    private val sut: EventModeListCollectTask,
    private val brawlStarsClient: BrawlStarsClient,
    private val repository: BrawlStarsApiEventModeJpaRepository,
    private val cleanUp: CleanUp,
) : CoreBatchContextTest() {
    @AfterEach
    fun tearDown() {
        cleanUp.all()
    }

    @Test
    fun `비어 있지 않은 응답이 오면 표를 응답으로 통째로 바꾼다`() {
        // given
        repository.save(BrawlStarsApiEventModeEntity(brawlStarsId = 99, name = "GONE", collectedAt = Instant.parse("2026-12-01T00:00:00Z")))
        every { brawlStarsClient.getGameModes() } returns
            ListResponse(
                items = listOf(EventTypeResponse(id = 1, name = "GEM GRAB"), EventTypeResponse(id = 2, name = null)),
                paging = null,
            )

        // when
        sut.collect()

        // then
        val modes = repository.findAll().associateBy { it.brawlStarsId }
        assertThat(modes.keys).containsExactlyInAnyOrder(1, 2)
        assertThat(modes.getValue(1).name).isEqualTo("GEM GRAB")
        assertThat(modes.getValue(2).name).isNull()
    }

    @Test
    fun `응답이 비어 있으면 표를 그대로 둔다`() {
        // given
        repository.save(
            BrawlStarsApiEventModeEntity(brawlStarsId = 1, name = "GEM GRAB", collectedAt = Instant.parse("2026-12-01T00:00:00Z")),
        )
        every { brawlStarsClient.getGameModes() } returns ListResponse(items = emptyList(), paging = null)

        // when
        sut.collect()

        // then
        assertThat(repository.findAll().map { it.brawlStarsId }).containsExactly(1)
    }
}

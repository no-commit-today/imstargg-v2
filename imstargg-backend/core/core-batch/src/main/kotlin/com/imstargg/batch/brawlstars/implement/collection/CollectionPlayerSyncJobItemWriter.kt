package com.imstargg.batch.brawlstars.implement.collection

import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionPlayerEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionPlayerJpaRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.batch.core.ExitStatus
import org.springframework.batch.core.listener.StepExecutionListener
import org.springframework.batch.core.step.StepExecution
import org.springframework.batch.infrastructure.item.Chunk
import org.springframework.batch.infrastructure.item.ItemWriter
import java.time.LocalDate

private val log = KotlinLogging.logger {}

/**
 * Spring Batch 6 의 `ChunkOrientedStepBuilder` 는 쓰기가 [StepExecutionListener] 면 저절로 리스너로 붙인다.
 */
open class CollectionPlayerSyncJobItemWriter<TBattle : Any>(
    private val collectionPlayerJpaRepository: CollectionPlayerJpaRepository,
    private val tagsOf: (List<TBattle>) -> Collection<String>,
    private val statsTarget: Boolean,
    private val date: LocalDate,
) : ItemWriter<TBattle>,
    StepExecutionListener {
    private var tagCount = 0L
    private var insertedCount = 0L
    private var markedCount = 0L
    private var tagReadNanos = 0L
    private var existingReadNanos = 0L
    private var writeNanos = 0L

    override fun write(chunk: Chunk<out TBattle>) {
        val tagReadStartedAt = System.nanoTime()
        val allTags = tagsOf(chunk.items).distinct()
        tagReadNanos += System.nanoTime() - tagReadStartedAt
        tagCount += allTags.size

        if (allTags.isEmpty()) return

        val existingReadStartedAt = System.nanoTime()
        val existingByTag =
            collectionPlayerJpaRepository
                .findAllByBrawlStarsTagIn(allTags)
                .associateBy { it.brawlStarsTag }
        existingReadNanos += System.nanoTime() - existingReadStartedAt

        val newPlayers =
            allTags
                .filter { it !in existingByTag }
                .map { CollectionPlayerEntity(brawlStarsTag = it, statsTarget = statsTarget) }
        val unmarkedPlayers =
            if (statsTarget) existingByTag.values.filter { !it.statsTarget } else emptyList()
        unmarkedPlayers.forEach { it.markStatsTarget() }

        if (newPlayers.isEmpty() && unmarkedPlayers.isEmpty()) return

        val writeStartedAt = System.nanoTime()
        if (newPlayers.isNotEmpty()) {
            collectionPlayerJpaRepository.saveAll(newPlayers)
        }
        collectionPlayerJpaRepository.flush()
        writeNanos += System.nanoTime() - writeStartedAt

        insertedCount += newPlayers.size
        markedCount += unmarkedPlayers.size
    }

    override fun afterStep(stepExecution: StepExecution): ExitStatus? {
        log.info {
            "[${stepExecution.jobExecution.jobInstance.jobName}] 요약 step=${stepExecution.stepName} date=$date " +
                "tags=$tagCount inserted=$insertedCount marked=$markedCount " +
                "tagReadMs=${tagReadNanos.toMillis()} existingReadMs=${existingReadNanos.toMillis()} writeMs=${writeNanos.toMillis()}"
        }
        return null
    }

    private fun Long.toMillis(): Long = this / 1_000_000
}

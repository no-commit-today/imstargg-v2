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
 * 전투의 팀원 태그를 수집 대상 플레이어 풀에 등록한다. 스텝이 끝나면 잡 · 스텝 이름을 붙여 요약 한 줄을 남긴다.
 *
 * Spring Batch 6 의 `ChunkOrientedStepBuilder` 는 쓰기가 [StepExecutionListener] 면 저절로 리스너로 붙인다.
 * 스텝에 `.listener(…)` 로 또 붙이면 요약이 두 번 남는다.
 *
 * @param statsTarget 참이면 통계 원본의 태그다: 없는 태그는 표시해서 넣고, 있는데 표시가 꺼진 태그는 켠다.
 *  거짓이면(계획 B) 없는 태그만 표시 없이 넣고, 있는 줄은 건드리지 않는다.
 * @param date 이 스텝이 읽는 전투 날짜. 요약에 적는다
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
        // 읽은 엔티티는 청크 트랜잭션의 영속 상태라 고치면 UPDATE 가 나간다. 표시와 수정 시각만 실린다(@DynamicUpdate)
        val unmarkedPlayers =
            if (statsTarget) existingByTag.values.filter { !it.statsTarget } else emptyList()
        unmarkedPlayers.forEach { it.markStatsTarget() }

        if (newPlayers.isEmpty() && unmarkedPlayers.isEmpty()) return

        // 켜기만 한 청크에서도 flush 한다. 안 하면 UPDATE 가 커밋 때 나가 writeMs 에 잡히지 않는다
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

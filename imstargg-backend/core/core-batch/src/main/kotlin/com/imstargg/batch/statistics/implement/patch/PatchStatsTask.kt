package com.imstargg.batch.statistics.implement.patch

import com.imstargg.batch.statistics.domain.StatsBattle
import com.imstargg.batch.statistics.domain.StatsBotMonitor
import com.imstargg.batch.statistics.domain.patch.PatchDateRange
import com.imstargg.batch.statistics.domain.patch.PatchStatsConstants
import com.imstargg.batch.statistics.domain.patch.StagingPatchId
import com.imstargg.batch.statistics.domain.patch.StatsCheckpointUpdate
import com.imstargg.batch.support.alert.AlertCommand
import com.imstargg.batch.support.alert.AlertManager
import com.imstargg.core.enums.StatsType
import com.imstargg.infrastructure.db.core.brawlstars.patch.repository.BrawlStarsPatchJpaRepository
import com.imstargg.infrastructure.db.core.statistics.StatsCheckpointEntity
import com.imstargg.infrastructure.db.core.statistics.repository.StatsCheckpointJpaRepository
import com.imstargg.support.datetime.toKoreaLocalDate
import io.github.oshai.kotlinlogging.KotlinLogging
import jakarta.persistence.EntityManager
import java.time.Clock
import java.time.Instant
import java.time.LocalDate

private val log = KotlinLogging.logger {}

/**
 * 통계 유형 하나의 한 번의 실행. 체크포인트 뒤에 새로 들어온 원본 전투를 패치마다 통계에 더한다.
 *
 * ## 한 실행 안에서 고정하는 값
 * 시각은 처음 한 번만 읽는다. 오늘(KST)과 상한 id 가 모두 그 시각에서 나오므로, 실행 도중 자정이나
 * 10분의 여유를 넘겨도 판단이 바뀌지 않는다. 상한 id 는 실행 시작 10분 전까지 저장된 원본 중 가장 큰 id 이고,
 * 찾는 날짜를 최근 8일로 좁힌다(적재가 받는 가장 오래된 전투가 7일 전이다).
 *
 * ## 평소 읽기 앞에서 하는 일
 * 1. 어드민에서 지운 패치의 통계 줄과 체크포인트 줄을 지운다.
 *    재집계의 임시 줄([StagingPatchId])은 진짜 패치가 지워졌을 때만 함께 지우고, 범위 맞추기와 평소 읽기에서는 건너뛴다.
 * 2. 적용한 범위가 지금의 범위와 다른 줄을 [PatchStatsRangeAligner] 로 하루씩 맞춘다. 끝나면 체크포인트 줄을 다시 읽는다.
 *    맞추기로 줄이 지워진 패치는 아래의 줄 만들기 규칙을 그대로 탄다.
 *
 * ## 평소 읽기
 * - 체크포인트 줄이 없는 패치는 줄을 만든다. 범위가 비었거나, 범위에 오늘까지의 날짜가 없거나,
 *   범위의 첫 날이 원본에 남은 가장 이른 날짜보다 이르면 만들지 않는다(앞부분이 빠진 통계가 온전해 보이지 않게).
 *   마지막 경우는 그 패치의 통계를 다시 만들 길이 없는 것이라 실행마다 warn 로그를 남긴다.
 * - 줄의 적용한 범위가 지금의 범위와 다르면 실패한다. 섞어 읽으면 새로 든 날의 전투를 두 번 더할 수 있다.
 *   맞추기가 정상으로 끝나면 닿지 않는 자리이고, 닿았다면 정렬기의 버그나 바깥의 개입이라 조용히 넘기지 않는다.
 * - 읽은 전투가 [checkpointBattleCount] 이상 쌓이면 저장하고 체크포인트를 그 쪽의 마지막 id 로 올린다.
 *   다 읽으면 남은 것을 저장하며 체크포인트를 상한 id 로 올린다. 새 전투가 없어도 올린다.
 *
 * ## 봇 감시
 * 감시를 만드는 자리가 있는 유형은 실행마다 감시 하나를 만들어 평소 읽기에서 읽은 전투만 넣는다(범위 맞추기로 다시 읽는
 * 전투는 넣지 않는다). 실행 끝에 한 번, 넣은 전투가 있으면 요약 로그를 남기고 경고 지표가 있으면 알림을 한 번 보낸다.
 * 이 구간의 예외는 로그만 남기고 잡을 실패시키지 않는다(`DiscordAlertManager` 는 전송 실패를 예외로 던진다).
 *
 * 읽기는 트랜잭션 밖에서 하고, 쓰기는 [PatchStatsWriter] 가 저장마다 자기 트랜잭션을 연다. 그래서 이 클래스에는
 * 트랜잭션을 걸지 않는다. 트랜잭션 밖이어도 잡의 스텝 안에서는 영속성 컨텍스트가 스텝 내내 살아 있어, 체크포인트 줄은
 * [findCheckpoints] 가 비우고 읽는다. 예외는 잡지 않는다. 잡이 그 자리에서 실패하고 다음 실행이 체크포인트에서 잇는다.
 */
class PatchStatsTask(
    private val patchJpaRepository: BrawlStarsPatchJpaRepository,
    private val checkpointJpaRepository: StatsCheckpointJpaRepository,
    private val entityManager: EntityManager,
    private val writer: PatchStatsWriter,
    private val rangeAligner: PatchStatsRangeAligner,
    private val alertManager: AlertManager,
    private val clock: Clock,
    private val checkpointBattleCount: Long,
) {
    fun <TBattle : StatsBattle> execute(aggregation: PatchStatsAggregation<TBattle>) {
        val now = clock.instant()
        val today = now.toKoreaLocalDate()
        val battleIdCap =
            aggregation.reader.findBattleIdCap(
                createdAtCap = now.minus(PatchStatsConstants.BATTLE_ID_CAP_MARGIN),
                startBattleDate = today.minusDays(PatchStatsConstants.BATTLE_ID_CAP_BATTLE_DAYS),
            )
        log.info { "패치 통계 실행 시작. statsType=${aggregation.statsType}, today=$today, battleIdCap=$battleIdCap" }

        val patches = patchJpaRepository.findAll().sortedBy { it.patchDate }
        val patchDates = patches.associate { it.id!! to it.patchDate }
        val dateRanges = PatchDateRange.resolveAll(patchDates)
        deleteDeletedPatches(aggregation = aggregation, dateRanges = dateRanges)
        alignRanges(aggregation = aggregation, patchDates = patchDates, dateRanges = dateRanges, today = today)
        val checkpoints = findCheckpoints(aggregation.statsType).associateBy { it.brawlStarsPatchId }
        val earliestBattleDate by lazy { aggregation.reader.findEarliestBattleDate() }
        val monitor = aggregation.createBotMonitor?.invoke()
        var monitoredBattleCount = 0L

        for (patch in patches) {
            val patchId = patch.id!!
            val dateRange = dateRanges.getValue(patchId)
            val checkpoint =
                checkpoints[patchId]
                    ?: createCheckpoint(
                        aggregation = aggregation,
                        brawlStarsPatchId = patchId,
                        dateRange = dateRange,
                        today = today,
                        earliestBattleDate = earliestBattleDate,
                    )
                    ?: continue
            val appliedRange = PatchDateRange(checkpoint.appliedStartDate, checkpoint.appliedEndDate)
            check(appliedRange == dateRange) {
                "맞추기 뒤에도 적용한 범위가 지금의 범위와 다르다. statsType=${aggregation.statsType}, patchId=$patchId, " +
                    "appliedRange=$appliedRange, dateRange=$dateRange"
            }
            monitoredBattleCount +=
                readNewBattles(
                    aggregation = aggregation,
                    checkpoint = checkpoint,
                    patchDate = patch.patchDate,
                    dateRange = dateRange,
                    battleIdCap = battleIdCap,
                    monitor = monitor,
                )
        }

        if (monitor != null && monitoredBattleCount > 0) {
            reportBotMonitor(jobName = aggregation.jobName, monitor = monitor)
        }
    }

    /** 요약 로그를 남기고 경고 지표가 있으면 알림을 한 번 보낸다. 예외는 로그만 남긴다. */
    private fun reportBotMonitor(
        jobName: String,
        monitor: StatsBotMonitor<*>,
    ) {
        try {
            log.info { "[$jobName] 봇 감시 - ${monitor.summary()}" }
            val warnings = monitor.metrics().filter { it.isWarning }
            if (warnings.isNotEmpty()) {
                alertManager.alert(
                    AlertCommand
                        .builder()
                        .warn()
                        .title("[$jobName] 봇 전투 규칙 이상 감지")
                        .content(warnings.joinToString("\n") { it.describe() })
                        .build(),
                )
            }
        } catch (ex: Exception) {
            log.error(ex) { "[$jobName] 봇 감시 요약 실패" }
        }
    }

    /**
     * 어드민에서 지운 패치(체크포인트 줄은 있는데 패치 목록에 없는 패치)의 통계 줄과 체크포인트 줄을 지운다.
     * 임시 줄은 진짜 패치가 지워졌을 때 임시 번호 그대로 지운다. 패치가 지워지면 재집계를 다시 돌릴 수 없어 치울 곳이 여기뿐이다.
     */
    private fun deleteDeletedPatches(
        aggregation: PatchStatsAggregation<*>,
        dateRanges: Map<Long, PatchDateRange>,
    ) {
        findCheckpoints(aggregation.statsType)
            .filter { StagingPatchId.toBrawlStarsPatchId(it.brawlStarsPatchId) !in dateRanges }
            .forEach { checkpoint ->
                writer.deletePatch(
                    table = aggregation.table,
                    brawlStarsPatchId = checkpoint.brawlStarsPatchId,
                    checkpointId = checkpoint.id!!,
                )
                log.info { "지워진 패치의 통계를 지웠다. statsType=${aggregation.statsType}, patchId=${checkpoint.brawlStarsPatchId}" }
            }
    }

    /**
     * 적용한 범위가 지금의 범위와 다른 줄을 하루씩 맞춘다. 범위가 다 빈 줄은 지워진다. patchDates 는 로그에만 쓴다.
     * 임시 줄은 맞추지 않는다. 범위가 어긋난 임시 값은 재집계가 교체 앞에서 거절한다.
     */
    private fun <TBattle : StatsBattle> alignRanges(
        aggregation: PatchStatsAggregation<TBattle>,
        patchDates: Map<Long, LocalDate>,
        dateRanges: Map<Long, PatchDateRange>,
        today: LocalDate,
    ) {
        findCheckpoints(aggregation.statsType).forEach { checkpoint ->
            if (StagingPatchId.isStaging(checkpoint.brawlStarsPatchId)) return@forEach
            val dateRange = dateRanges.getValue(checkpoint.brawlStarsPatchId)
            if (PatchDateRange(checkpoint.appliedStartDate, checkpoint.appliedEndDate) != dateRange) {
                rangeAligner.align(
                    aggregation = aggregation,
                    checkpoint = checkpoint,
                    patchDate = patchDates.getValue(checkpoint.brawlStarsPatchId),
                    dateRange = dateRange,
                    today = today,
                )
            }
        }
    }

    /** 줄을 만들고 다시 읽어 준다. 만들지 않는 경우에는 null. */
    private fun createCheckpoint(
        aggregation: PatchStatsAggregation<*>,
        brawlStarsPatchId: Long,
        dateRange: PatchDateRange,
        today: LocalDate,
        earliestBattleDate: LocalDate?,
    ): StatsCheckpointEntity? {
        if (dateRange.isEmpty || dateRange.startDate > today) return null
        if (earliestBattleDate == null || earliestBattleDate > dateRange.startDate) {
            log.warn {
                "범위의 첫 날이 원본에 없어 체크포인트 줄을 만들지 않는다. 이 패치의 통계는 쌓이지 않는다. " +
                    "statsType=${aggregation.statsType}, patchId=$brawlStarsPatchId, dateRange=$dateRange, " +
                    "earliestBattleDate=$earliestBattleDate"
            }
            return null
        }

        writer.createCheckpoint(statsType = aggregation.statsType, brawlStarsPatchId = brawlStarsPatchId, dateRange = dateRange)
        log.info { "체크포인트 줄을 만들었다. statsType=${aggregation.statsType}, patchId=$brawlStarsPatchId, dateRange=$dateRange" }
        return findCheckpoints(aggregation.statsType)
            .single { it.brawlStarsPatchId == brawlStarsPatchId }
    }

    /**
     * 체크포인트 줄은 모두 여기서 읽는다. 읽기 직전에 영속성 컨텍스트를 비운다.
     *
     * 잡의 스텝 안에서는 스텝에 트랜잭션 매니저가 없어도 영속성 컨텍스트가 스텝 내내 살아 있다. 비우지 않으면 범위 맞추기가
     * SQL 로 고친 줄을 다시 읽어도 처음 읽은 인스턴스가 옛 범위 그대로 와서, 맞춘 뒤의 범위 확인이 실행을 실패시킨다
     * (패치를 등록·삭제하거나 패치일을 고친 뒤의 첫 실행). 스텝 밖에서 부르는 테스트로는 보이지 않아
     * 잡 테스트(`PatchStatsJobConfigTest`)가 고정한다. 이 태스크는 엔티티를 고쳐 저장하지 않으므로
     * (쓰기는 [PatchStatsWriter] 의 SQL) 비워서 잃는 변경이 없다.
     *
     * 재집계([PatchStatsRebuildTask])는 같은 뿌리를 다르게 푼다. 몇 시간 쌓은 뒤에 체크포인트를 다시 읽어, 스텝 내내 쥔 연결이
     * 그 사이 끊기는 문제까지 있어서 읽기마다 새 읽기 전용 트랜잭션을 연다. 이 태스크는 비우기로 둔다.
     */
    private fun findCheckpoints(statsType: StatsType): List<StatsCheckpointEntity> {
        entityManager.clear()
        return checkpointJpaRepository.findAllByStatsType(statsType)
    }

    /**
     * 읽은 전투 수를 준다. 읽지 않았으면 0. 읽은 전투는 모두 monitor 에 넣는다. patchDate 는 로그에만 쓴다.
     *
     * 커밋 경계: [checkpointBattleCount] 건마다 [PatchStatsWriter.add] 한 번이 진짜 패치 번호의 통계 줄 더하기와 체크포인트 올리기를
     * 한 트랜잭션으로 커밋한다. 도중에 실패하면 마지막으로 커밋한 체크포인트에서 다음 실행이 잇는다.
     *
     * 재집계([PatchStatsRebuildTask])는 닮은 루프를 따로 둔다. 쓰는 줄(임시 패치 번호)과 커밋·다시 실행의 경계가 달라 합치지 않는다.
     * 같아야 하는 값은 [PatchStatsAggregation] 의 집계기 하나가 정하고, 두 흐름이 같은 통계를 내는 것은
     * `PatchStatsRebuildTaskTest` 의 `같은 규칙으로 재집계하면 통계와 체크포인트 자리가 그대로다` 가 지킨다.
     */
    private fun <TBattle : StatsBattle> readNewBattles(
        aggregation: PatchStatsAggregation<TBattle>,
        checkpoint: StatsCheckpointEntity,
        patchDate: LocalDate,
        dateRange: PatchDateRange,
        battleIdCap: Long?,
        monitor: StatsBotMonitor<TBattle>?,
    ): Long {
        if (battleIdCap == null || battleIdCap <= checkpoint.lastReadBattleId) return 0L

        var version = checkpoint.version
        var lastBattleAt = checkpoint.lastBattleAt
        var aggregator = aggregation.createAggregator()
        var unsavedBattleCount = 0L
        var unsavedLastBattleAt: Instant? = null
        var readBattleCount = 0L
        var saveCount = 0
        var rowCount = 0L

        fun save(lastReadBattleId: Long) {
            val startedAt = System.nanoTime()
            lastBattleAt = listOfNotNull(lastBattleAt, unsavedLastBattleAt).maxOrNull()
            val savedRowCount =
                writer.add(
                    table = aggregation.table,
                    brawlStarsPatchId = checkpoint.brawlStarsPatchId,
                    checkpoint =
                        StatsCheckpointUpdate(
                            checkpointId = checkpoint.id!!,
                            version = version,
                            lastReadBattleId = lastReadBattleId,
                            appliedStartDate = dateRange.startDate,
                            appliedEndDate = dateRange.endDate,
                            lastBattleAt = lastBattleAt,
                        ),
                    counts = aggregator.toCounts(),
                )
            val elapsedMs = (System.nanoTime() - startedAt) / 1_000_000
            version++
            saveCount++
            rowCount += savedRowCount
            log.info {
                "패치 통계를 저장했다. statsType=${aggregation.statsType}, patchId=${checkpoint.brawlStarsPatchId}, " +
                    "patchDate=$patchDate, rowCount=$savedRowCount, elapsedMs=$elapsedMs"
            }
            aggregator = aggregation.createAggregator()
            unsavedBattleCount = 0L
            unsavedLastBattleAt = null
        }

        aggregation.reader.read(
            dateRange = dateRange,
            afterBattleId = checkpoint.lastReadBattleId,
            battleIdCap = battleIdCap,
        ) { battles ->
            battles.forEach {
                aggregator.aggregate(it)
                monitor?.record(it)
            }
            unsavedBattleCount += battles.size
            readBattleCount += battles.size
            unsavedLastBattleAt = listOfNotNull(unsavedLastBattleAt, battles.maxOf { it.battleAt }).max()
            if (unsavedBattleCount >= checkpointBattleCount) {
                save(lastReadBattleId = battles.last().id)
            }
        }
        save(lastReadBattleId = battleIdCap)

        log.info {
            "패치 통계를 더했다. statsType=${aggregation.statsType}, patchId=${checkpoint.brawlStarsPatchId}, " +
                "patchDate=$patchDate, readBattleCount=$readBattleCount, saveCount=$saveCount, rowCount=$rowCount, " +
                "lastReadBattleId=$battleIdCap"
        }
        return readBattleCount
    }
}

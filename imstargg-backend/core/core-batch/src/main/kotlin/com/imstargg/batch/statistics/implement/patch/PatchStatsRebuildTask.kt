package com.imstargg.batch.statistics.implement.patch

import com.imstargg.batch.statistics.domain.StatsBattle
import com.imstargg.batch.statistics.domain.patch.PatchDateRange
import com.imstargg.batch.statistics.domain.patch.StagingPatchId
import com.imstargg.batch.statistics.domain.patch.StatsCheckpointUpdate
import com.imstargg.core.enums.StatsType
import com.imstargg.infrastructure.db.core.brawlstars.patch.repository.BrawlStarsPatchJpaRepository
import com.imstargg.infrastructure.db.core.statistics.StatsCheckpointEntity
import com.imstargg.infrastructure.db.core.statistics.repository.StatsCheckpointJpaRepository
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.transaction.PlatformTransactionManager
import org.springframework.transaction.TransactionDefinition
import org.springframework.transaction.support.TransactionTemplate
import java.time.Duration
import java.time.Instant
import java.time.LocalDate

private val log = KotlinLogging.logger {}

/**
 * 한 (통계 유형, 패치)의 재집계. 원본에서 처음부터 다시 집계해 임시 줄로 쌓은 뒤, 진짜 줄과 한 트랜잭션에서 바꾼다.
 *
 * ## 지키는 규칙
 * 한 패치의 통계는 "전투 날짜가 적용한 범위 안이고 id 가 체크포인트 이하"인 원본 전투를 집계한 값과 같다.
 * 임시 줄은 같은 통계 테이블에 임시 패치 번호([StagingPatchId])로 두고, 진행은 임시 체크포인트 줄에 둔다.
 * 임시 통계 줄은 지울 때도 쓸 때도 살아 있는 제 임시 체크포인트를 조건부로 올리는 트랜잭션에서만 건드린다.
 * 체크포인트 없이 줄부터 지우면, 그 사이 자리를 잡은 다른 재집계의 줄을 지우고도 그 실행을 실패시키지 못해
 * 그 실행이 모자란 줄을 진짜 줄과 바꾼다.
 *
 * ## 순서
 * 1. 패치일의 패치를 찾는다. 없으면 실패한다.
 * 2. 자리 잡기: 임시 체크포인트 줄이 있으면 지우고, 패치의 지금 범위로 새로 만들고, 그 줄을 조건부로 올리는 트랜잭션에서
 *    임시 통계 줄을 모두 지운다. 아래 확인보다 먼저 해서, 건너뛰거나 거절하는 실행도 앞선 시도의 임시 통계 줄은 치운다.
 *    그 사이 다른 재집계가 먼저 만들었으면 유일 키에 걸려 실패한다(잡지 않는다).
 * 3. 확인: 진짜 체크포인트 줄이 없으면 제 임시 체크포인트 줄을 지우고 건너뛴다(false). 적용한 범위의 첫 날이 원본에 남은
 *    가장 이른 날짜보다 이르면 실패한다(앞부분이 빠진 통계로 온전한 통계를 덮지 않는다).
 * 4. 고정: 진짜 체크포인트의 `lastReadBattleId`(C)와 적용한 범위(R)를 이 실행 내내 쓴다.
 *    진짜 체크포인트는 여기서 한 번, 교체 시도마다 한 번만 읽는다.
 * 5. 쌓기: "전투 날짜가 R 안이고 0 < id ≤ C"인 원본을 평소 잡과 같은 집계기로 모아 [checkpointBattleCount] 건마다
 *    임시 패치 번호에 더하고, 마지막 저장에서 임시 체크포인트를 C 로 올린다. C 가 0 이면 읽지 않는다. 봇 감시는 돌리지 않는다.
 * 6. 원본 다시 확인: 다 읽은 뒤 R 의 첫 날이 원본에 남아 있는지 한 번 더 본다. 원본 파티션은 오래된 날부터 지워지고
 *    읽기는 쪽마다 트랜잭션 밖에서 하므로, 쌓는 도중에 첫 날이 지워지면 그날의 전투가 조용히 빠진다.
 *    끝에서 첫 날이 남아 있으면 읽는 동안 범위의 어느 날도 지워지지 않은 것이다.
 * 7. 교체: 진짜 체크포인트를 다시 읽어 적용한 범위가 R 인지 보고(다르면 실패), [PatchStatsWriter.swapStaging] 에
 *    방금 읽은 수정 번호와 C·R 을 넘긴다. 진짜 체크포인트의 수정 번호에 밀리면 [swapAttemptInterval] 만큼 쉬고 다시 읽어 다시 한다.
 *    [swapAttemptCountCap] 번 모두 밀리면 실패한다. R 을 확인한 뒤 R 을 그대로 넘기므로 교체가 적용한 범위를 바꾸지 않는다.
 * 8. 끝: 읽은 전투 수, 저장 횟수, 줄 수, 쌓기와 교체에 걸린 시간, 교체 시도 횟수를 로그로 남긴다.
 *
 * ## 평소 잡과 다른 재집계와 겹칠 때
 * - 쌓는 동안 평소 잡이 돈다: 서로 다른 줄을 쓴다. 교체 뒤 체크포인트는 C 로 물러나고, 평소 잡이 그 사이 더한 C 뒤의 몫은
 *   다음 평소 실행이 다시 더한다.
 * - 교체하는 순간 평소 잡이 쓰는 중이다: 먼저 커밋한 쪽이 이긴다. 재집계가 지면 다시 시도하고, 평소 잡이 지면 그 실행이
 *   수정 번호 불일치로 실패하고 다음 실행이 잇는다.
 * - 쌓는 동안 범위 맞추기가 돈다(패치 등록·수정): 교체 앞의 범위 확인에서 실패한다. 진짜 줄은 그대로다.
 * - 같은 대상의 재집계가 둘 돈다: 나중 것이 자리 잡기로 앞의 임시 체크포인트를 지우므로, 앞의 것은 다음 지우기·더하기·교체에서
 *   수정 번호 불일치로 실패한다. 서로를 보지 못하고 거의 함께 시작했으면 나중에 만들려는 쪽이 유일 키에 걸린다.
 *   어느 쪽도 남의 임시 통계 줄을 지우지 못한다.
 *
 * ## 다시 실행하면 처음부터
 * 앞선 시도의 임시 줄에 이어 쌓지 않고 자리 잡기에서 지운다. 죽은 시도와 다시 실행 사이에 코드가 바뀌었을 수 있어,
 * 이어 쌓으면 두 규칙이 섞인다. 도중에 죽으면 그때까지 쌓은 시간을 버린다.
 *
 * 집계 규칙은 [PatchStatsAggregation] 의 집계기에 있다. 읽고 저장하는 흐름은 [PatchStatsTask] 와 따로 두되 값을 정하는 규칙은
 * 집계기 하나라 둘이 어긋나지 않는다. 원본 읽기는 리더가 트랜잭션 밖에서 하고, 패치·체크포인트 읽기는 [read] 가 읽을 때마다
 * 자기 트랜잭션을 연다. 쓰기는 [PatchStatsWriter] 가 저장마다 자기 트랜잭션을 연다.
 * 예외는 잡지 않는다. 남은 임시 줄은 화면과 평소 잡이 보지 않고, 같은 대상의 다음 재집계가 치운다.
 */
class PatchStatsRebuildTask(
    private val patchJpaRepository: BrawlStarsPatchJpaRepository,
    private val checkpointJpaRepository: StatsCheckpointJpaRepository,
    txManager: PlatformTransactionManager,
    private val writer: PatchStatsWriter,
    private val checkpointBattleCount: Long,
    private val swapAttemptCountCap: Int,
    private val swapAttemptInterval: Duration,
) {
    private val readTransactionTemplate =
        TransactionTemplate(txManager).apply {
            propagationBehavior = TransactionDefinition.PROPAGATION_REQUIRES_NEW
            isReadOnly = true
        }

    /** 다시 쌓아 바꿨으면 true, 진짜 체크포인트가 없어 건너뛰었으면 false. 그 밖의 경우는 예외다. */
    fun <TBattle : StatsBattle> execute(
        aggregation: PatchStatsAggregation<TBattle>,
        patchDate: LocalDate,
    ): Boolean {
        val patches = read { patchJpaRepository.findAll() }
        val patch = requireNotNull(patches.find { it.patchDate == patchDate }) { "패치일의 패치가 없다. patchDate=$patchDate" }
        val brawlStarsPatchId = patch.id!!
        val dateRange = PatchDateRange.resolveAll(patches.associate { it.id!! to it.patchDate }).getValue(brawlStarsPatchId)
        log.info {
            "패치 통계 재집계를 시작한다(자리 잡기 앞). statsType=${aggregation.statsType}, patchId=$brawlStarsPatchId, " +
                "patchDate=$patchDate"
        }

        val stagingCheckpointId = createStaging(aggregation = aggregation, brawlStarsPatchId = brawlStarsPatchId, dateRange = dateRange)

        val checkpoint = findCheckpoint(aggregation.statsType, brawlStarsPatchId)
        if (checkpoint == null) {
            writer.deleteStagingCheckpoint(stagingCheckpointId)
            log.info {
                "진짜 체크포인트가 없어 재집계를 건너뛴다. statsType=${aggregation.statsType}, patchId=$brawlStarsPatchId, " +
                    "patchDate=$patchDate"
            }
            return false
        }
        val battleIdCap = checkpoint.lastReadBattleId
        val appliedRange = PatchDateRange(checkpoint.appliedStartDate, checkpoint.appliedEndDate)
        checkEarliestBattleDate(aggregation = aggregation, brawlStarsPatchId = brawlStarsPatchId, appliedRange = appliedRange)
        log.info {
            "패치 통계 재집계의 쌓기를 시작한다. statsType=${aggregation.statsType}, patchId=$brawlStarsPatchId, " +
                "patchDate=$patchDate, battleIdCap=$battleIdCap, appliedRange=$appliedRange"
        }

        accumulateAndSwap(
            aggregation = aggregation,
            brawlStarsPatchId = brawlStarsPatchId,
            patchDate = patchDate,
            stagingCheckpointId = stagingCheckpointId,
            battleIdCap = battleIdCap,
            appliedRange = appliedRange,
        )
        return true
    }

    /**
     * 임시 패치 번호를 이 실행의 것으로 만들고 앞선 시도의 임시 통계 줄을 비운다. 만든 임시 체크포인트의 id 를 준다.
     * 끝나면 그 줄의 수정 번호는 1 이다.
     *
     * 지우기는 수정 번호 0 의 조건부 갱신과 한 트랜잭션이다. 다시 읽은 줄이 그 사이 다른 재집계가 갈아 치운 것이어도,
     * 그 재집계가 아직 지우기 전(수정 번호 0)이라 쌓은 줄이 없거나, 이미 올렸으면 여기서 실패한다.
     */
    private fun createStaging(
        aggregation: PatchStatsAggregation<*>,
        brawlStarsPatchId: Long,
        dateRange: PatchDateRange,
    ): Long {
        val statsType = aggregation.statsType
        val stagingPatchId = StagingPatchId.of(brawlStarsPatchId)
        findCheckpoint(statsType, stagingPatchId)?.let {
            log.info {
                "앞선 시도의 임시 체크포인트를 지운다. statsType=$statsType, stagingPatchId=$stagingPatchId, " +
                    "stagingCheckpointId=${it.id}, version=${it.version}, lastReadBattleId=${it.lastReadBattleId}, " +
                    "updatedAt=${it.updatedAt}"
            }
            writer.deleteStagingCheckpoint(it.id!!)
        }
        writer.createCheckpoint(statsType = statsType, brawlStarsPatchId = stagingPatchId, dateRange = dateRange)
        val stagingCheckpointId =
            checkNotNull(findCheckpoint(statsType, stagingPatchId)) {
                "만든 임시 체크포인트 줄이 없다. statsType=$statsType, stagingPatchId=$stagingPatchId"
            }.id!!
        writer.deleteStaging(
            table = aggregation.table,
            stagingPatchId = stagingPatchId,
            checkpoint =
                StatsCheckpointUpdate(
                    checkpointId = stagingCheckpointId,
                    version = 0L,
                    lastReadBattleId = 0L,
                    appliedStartDate = dateRange.startDate,
                    appliedEndDate = dateRange.endDate,
                    lastBattleAt = null,
                ),
        )
        return stagingCheckpointId
    }

    private fun <TBattle : StatsBattle> accumulateAndSwap(
        aggregation: PatchStatsAggregation<TBattle>,
        brawlStarsPatchId: Long,
        patchDate: LocalDate,
        stagingCheckpointId: Long,
        battleIdCap: Long,
        appliedRange: PatchDateRange,
    ) {
        val stagingPatchId = StagingPatchId.of(brawlStarsPatchId)
        val accumulateStartedAt = System.nanoTime()
        var stagingVersion = 1L
        var lastBattleAt: Instant? = null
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
                    brawlStarsPatchId = stagingPatchId,
                    checkpoint =
                        StatsCheckpointUpdate(
                            checkpointId = stagingCheckpointId,
                            version = stagingVersion,
                            lastReadBattleId = lastReadBattleId,
                            appliedStartDate = appliedRange.startDate,
                            appliedEndDate = appliedRange.endDate,
                            lastBattleAt = lastBattleAt,
                        ),
                    counts = aggregator.toCounts(),
                )
            stagingVersion++
            saveCount++
            rowCount += savedRowCount
            log.info {
                "패치 통계 재집계의 임시 줄을 저장했다. statsType=${aggregation.statsType}, patchId=$brawlStarsPatchId, " +
                    "lastReadBattleId=$lastReadBattleId, battleIdCap=$battleIdCap, rowCount=$savedRowCount, " +
                    "elapsedMs=${elapsedMsSince(startedAt)}"
            }
            aggregator = aggregation.createAggregator()
            unsavedBattleCount = 0L
            unsavedLastBattleAt = null
        }

        if (battleIdCap > 0) {
            aggregation.reader.read(dateRange = appliedRange, afterBattleId = 0L, battleIdCap = battleIdCap) { battles ->
                battles.forEach { aggregator.aggregate(it) }
                unsavedBattleCount += battles.size
                readBattleCount += battles.size
                unsavedLastBattleAt = listOfNotNull(unsavedLastBattleAt, battles.maxOf { it.battleAt }).max()
                if (unsavedBattleCount >= checkpointBattleCount) {
                    save(lastReadBattleId = battles.last().id)
                }
            }
            save(lastReadBattleId = battleIdCap)
        }
        checkEarliestBattleDate(aggregation = aggregation, brawlStarsPatchId = brawlStarsPatchId, appliedRange = appliedRange)
        val accumulateMs = elapsedMsSince(accumulateStartedAt)

        val swapStartedAt = System.nanoTime()
        val swapAttemptCount =
            swap(
                aggregation = aggregation,
                brawlStarsPatchId = brawlStarsPatchId,
                stagingCheckpointId = stagingCheckpointId,
                stagingVersion = stagingVersion,
                battleIdCap = battleIdCap,
                appliedRange = appliedRange,
                lastBattleAt = lastBattleAt,
            )
        log.info {
            "패치 통계를 재집계해 교체했다. statsType=${aggregation.statsType}, patchId=$brawlStarsPatchId, patchDate=$patchDate, " +
                "readBattleCount=$readBattleCount, saveCount=$saveCount, rowCount=$rowCount, accumulateMs=$accumulateMs, " +
                "swapMs=${elapsedMsSince(swapStartedAt)}, swapAttemptCount=$swapAttemptCount"
        }
    }

    /**
     * 임시 줄을 진짜 줄과 바꾸고, 시도한 횟수를 준다.
     *
     * 시도마다 진짜 체크포인트를 다시 읽는다. 적용한 범위가 R 과 다르면 쌓는 사이에 범위 맞추기가 돈 것이라
     * 쌓은 값이 지금 범위와 맞지 않으므로 다시 시도하지 않고 실패한다. 수정 번호에 밀린 것은 평소 잡의 저장과 겹친 것이라
     * 다시 읽으면 풀린다.
     */
    private fun swap(
        aggregation: PatchStatsAggregation<*>,
        brawlStarsPatchId: Long,
        stagingCheckpointId: Long,
        stagingVersion: Long,
        battleIdCap: Long,
        appliedRange: PatchDateRange,
        lastBattleAt: Instant?,
    ): Int {
        for (attempt in 1..swapAttemptCountCap) {
            val checkpoint =
                checkNotNull(findCheckpoint(aggregation.statsType, brawlStarsPatchId)) {
                    "교체할 진짜 체크포인트 줄이 없다. statsType=${aggregation.statsType}, patchId=$brawlStarsPatchId"
                }
            val currentRange = PatchDateRange(checkpoint.appliedStartDate, checkpoint.appliedEndDate)
            check(currentRange == appliedRange) {
                "쌓는 사이에 진짜 체크포인트의 적용한 범위가 바뀌었다. 다시 실행해야 한다. statsType=${aggregation.statsType}, " +
                    "patchId=$brawlStarsPatchId, appliedRange=$appliedRange, currentRange=$currentRange"
            }
            val swapped =
                writer.swapStaging(
                    table = aggregation.table,
                    brawlStarsPatchId = brawlStarsPatchId,
                    checkpoint =
                        StatsCheckpointUpdate(
                            checkpointId = checkpoint.id!!,
                            version = checkpoint.version,
                            lastReadBattleId = battleIdCap,
                            appliedStartDate = appliedRange.startDate,
                            appliedEndDate = appliedRange.endDate,
                            lastBattleAt = lastBattleAt,
                        ),
                    stagingCheckpointId = stagingCheckpointId,
                    stagingVersion = stagingVersion,
                )
            if (swapped) return attempt
            if (attempt < swapAttemptCountCap) {
                log.info {
                    "진짜 체크포인트의 수정 번호가 바뀌어 교체를 다시 시도한다. statsType=${aggregation.statsType}, " +
                        "patchId=$brawlStarsPatchId, attempt=$attempt"
                }
                Thread.sleep(swapAttemptInterval)
            }
        }
        error(
            "교체를 $swapAttemptCountCap 번 시도했지만 진짜 체크포인트의 수정 번호가 계속 바뀌었다. " +
                "statsType=${aggregation.statsType}, patchId=$brawlStarsPatchId",
        )
    }

    /** 적용한 범위의 첫 날이 원본에 남은 가장 이른 날짜보다 이르면(원본이 없어도) 실패한다. */
    private fun checkEarliestBattleDate(
        aggregation: PatchStatsAggregation<*>,
        brawlStarsPatchId: Long,
        appliedRange: PatchDateRange,
    ) {
        val earliestBattleDate = aggregation.reader.findEarliestBattleDate()
        check(earliestBattleDate != null && earliestBattleDate <= appliedRange.startDate) {
            "적용한 범위의 첫 날이 원본에 없다(원본이 지워졌다). statsType=${aggregation.statsType}, patchId=$brawlStarsPatchId, " +
                "appliedRange=$appliedRange, earliestBattleDate=$earliestBattleDate"
        }
    }

    /** 체크포인트 줄(진짜·임시)은 모두 여기서 읽는다. */
    private fun findCheckpoint(
        statsType: StatsType,
        patchId: Long,
    ): StatsCheckpointEntity? = read { checkpointJpaRepository.findAllByStatsType(statsType).find { it.brawlStarsPatchId == patchId } }

    /**
     * 패치·체크포인트 읽기는 모두 이 읽기 전용 트랜잭션에서 한다. 트랜잭션마다 새 EntityManager 가 연결을 잡고, 끝나면 둘 다 닫혀
     * 연결이 풀로 돌아간다.
     *
     * 잡의 스텝 안에서 트랜잭션 없이 읽으면 연결을 스텝 내내 쥔다. 스텝은 트랜잭션 매니저를 넘기지 않아도 Resourceless 트랜잭션의
     * 동기화를 켜 두어, 공유 EntityManager 가 스텝(태스클릿 한 번)이 끝날 때 닫히는 EntityManager 하나에 묶인다. Spring 은 Hibernate 를
     * 처음 쓸 때 연결을 잡아 닫을 때 놓는 방식으로 두므로, 그 연결은 쌓는 몇 시간 동안 쉬다가 운영 DB 의 `idle_session_timeout`(40분)에
     * 끊기고 교체 앞의 체크포인트 읽기가 실패했다(2026-11-30 결과형, 1시간 16분). 리포지토리의 선언한 조회 메서드(`findAllByStatsType`)는
     * 자기 트랜잭션을 열지 않아 그 EntityManager 를 탄다.
     *
     * 트랜잭션마다 영속성 컨텍스트도 새것이라, 다른 프로세스(다른 파드의 평소 잡)가 고친 줄을 다시 읽으면 새 값이 온다. 교체의 다시 시도가
     * 여기에 기댄다. 둘 다 스텝 밖에서 부르는 테스트로는 보이지 않아 잡 테스트(`PatchStatsRebuildJobConfigTest`)가 고정한다.
     */
    private fun <T> read(action: () -> T): T = readTransactionTemplate.execute { action() }

    private fun elapsedMsSince(startedAt: Long): Long = (System.nanoTime() - startedAt) / 1_000_000
}

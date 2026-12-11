package com.imstargg.batch.statistics.measure

import io.github.oshai.kotlinlogging.KotlinLogging
import org.hibernate.stat.Statistics
import org.springframework.jdbc.core.JdbcTemplate
import java.lang.management.ManagementFactory
import java.nio.file.Files
import java.nio.file.Path
import java.nio.file.StandardOpenOption
import java.time.Instant
import java.util.concurrent.atomic.AtomicLong
import kotlin.concurrent.thread

private val log = KotlinLogging.logger {}

/**
 * 측정의 단계마다 시간 · SQL 수 · DB 가 읽은 쪽 수 · 최대 사용 힙 · GC 를 잰다. 잰 줄은 `log.info` 와 함께
 * `build/measure/player-percentile-measure.log` 에 바로 덧붙인다(JVM 이 죽어도 앞 줄이 남는다).
 *
 * DB 통계는 백엔드가 쉬는 동안 늦게(10초 안) 반영되므로, 단계의 경계마다 11초 기다린 뒤 읽는다. 기다리는 시간은 단계의 시간에 들지 않는다.
 */
class PlayerPercentileMeasureRecorder(
    private val jdbcTemplate: JdbcTemplate,
    private val statistics: Statistics,
    private val testName: String,
) : AutoCloseable {
    private val runtime = Runtime.getRuntime()
    private val maxUsedHeap = AtomicLong()
    private val maxOldGenAfterGc = AtomicLong()
    private val oldGenPool = ManagementFactory.getMemoryPoolMXBeans().first { it.name == "Tenured Gen" }
    private val fullGcBean = ManagementFactory.getGarbageCollectorMXBeans().first { "Tenured Gen" in it.memoryPoolNames }

    @Volatile
    private var lastSeenFullGcCount = fullGcBean.collectionCount

    @Volatile
    private var stopped = false
    private val sampler =
        thread(isDaemon = true, name = "measure-heap-sampler") {
            while (!stopped) {
                sampleHeap()
                Thread.sleep(10)
            }
        }
    private var mark = readMark()
    val stages = mutableListOf<PlayerPercentileMeasureStage>()

    init {
        write(
            "[$testName] 시작 at=${Instant.now()} maxHeap=${runtime.maxMemory()} processors=${runtime.availableProcessors()} " +
                "gc=${ManagementFactory.getGarbageCollectorMXBeans().joinToString("+") { it.name }} " +
                "vacuumRunning=${mark.vacuumRunning} valueAutovacuumCount=${mark.valueAutovacuumCount}",
        )
    }

    /** 쪽마다 부른다. 표본 스레드와 함께 불러도 된다(가장 큰 값만 남긴다). */
    @Synchronized
    fun sampleHeap() {
        val used = runtime.totalMemory() - runtime.freeMemory()
        maxUsedHeap.accumulateAndGet(used) { a, b -> maxOf(a, b) }
        // 늙은 세대를 거둔 직후의 사용량. 살아 남은 것의 크기다. 새로 거둔 때만 읽는다(앞 단계의 값을 쓰지 않는다)
        val fullGcCount = fullGcBean.collectionCount
        if (fullGcCount != lastSeenFullGcCount) {
            lastSeenFullGcCount = fullGcCount
            maxOldGenAfterGc.accumulateAndGet(oldGenPool.collectionUsage.used) { a, b -> maxOf(a, b) }
        }
    }

    fun <T> stage(
        name: String,
        block: () -> T,
    ): T {
        maxUsedHeap.set(0)
        maxOldGenAfterGc.set(0)
        val fullGcCountBefore = fullGcBean.collectionCount
        sampleHeap()
        val gcCountBefore = gcCount()
        val gcMillisBefore = gcMillis()
        val statementsBefore = statistics.prepareStatementCount
        val startedAt = System.nanoTime()
        val result = block()
        val elapsedMillis = (System.nanoTime() - startedAt) / 1_000_000
        sampleHeap()
        val maxUsedHeapBytes = maxUsedHeap.get()
        val fullGcCount = fullGcBean.collectionCount - fullGcCountBefore
        // 단계 안에 늙은 세대를 거두지 않았으면 앞의 값이라 쓰지 않는다
        val maxOldGenAfterGcBytes = if (fullGcCount > 0) maxOldGenAfterGc.get() else -1L
        val statements = statistics.prepareStatementCount - statementsBefore
        val gcCount = gcCount() - gcCountBefore
        val gcMillis = gcMillis() - gcMillisBefore
        val before = mark
        val after = readMark()
        mark = after
        val stage =
            PlayerPercentileMeasureStage(
                name = name,
                elapsedMillis = elapsedMillis,
                statements = statements,
                blocksRead = after.blocksRead - before.blocksRead,
                blocksHit = after.blocksHit - before.blocksHit,
                valueTableBlocksRead = after.valueTableBlocksRead - before.valueTableBlocksRead,
                valueTableBlocksHit = after.valueTableBlocksHit - before.valueTableBlocksHit,
                maxUsedHeapBytes = maxUsedHeapBytes,
                gcCount = gcCount,
                gcMillis = gcMillis,
                fullGcCount = fullGcCount,
                maxOldGenAfterGcBytes = maxOldGenAfterGcBytes,
                vacuumRunning = maxOf(before.vacuumRunning, after.vacuumRunning),
            )
        stages += stage
        write("[$testName] 단계 $stage")
        return result
    }

    /** 단계 밖에서 GC 를 돌린 뒤의 사용 힙. 살아 있는 것의 크기에 가깝다. */
    fun liveHeapAfterGc(label: String): Long {
        System.gc()
        System.gc()
        val used = runtime.totalMemory() - runtime.freeMemory()
        write("[$testName] GC 뒤 사용 힙 $label=$used")
        return used
    }

    fun note(text: String) = write("[$testName] $text")

    /** 단계의 합을 남긴다. */
    override fun close() {
        stopped = true
        sampler.join()
        write(
            "[$testName] 합 elapsedMillis=${stages.sumOf { it.elapsedMillis }} statements=${stages.sumOf { it.statements }} " +
                "blocksRead=${stages.sumOf { it.blocksRead }} blocksHit=${stages.sumOf { it.blocksHit }} " +
                "maxUsedHeapBytes=${stages.maxOfOrNull { it.maxUsedHeapBytes } ?: 0} gcCount=${stages.sumOf { it.gcCount }} " +
                "gcMillis=${stages.sumOf { it.gcMillis }} valueAutovacuumCount=${mark.valueAutovacuumCount} " +
                "vacuumRunning=${stages.maxOfOrNull { it.vacuumRunning } ?: 0}",
        )
    }

    private fun gcCount(): Long = ManagementFactory.getGarbageCollectorMXBeans().sumOf { it.collectionCount }

    private fun gcMillis(): Long = ManagementFactory.getGarbageCollectorMXBeans().sumOf { it.collectionTime }

    private fun readMark(): PlayerPercentileMeasureStatsMark {
        Thread.sleep(STATS_FLUSH_WAIT_MILLIS)
        val database =
            jdbcTemplate.queryForMap(
                "select blks_read, blks_hit from pg_stat_database where datname = current_database()",
            )
        val valueTable =
            jdbcTemplate.queryForMap(
                """
                select coalesce(heap_blks_read, 0) + coalesce(idx_blks_read, 0) + coalesce(toast_blks_read, 0) + coalesce(tidx_blks_read, 0) as blks_read,
                       coalesce(heap_blks_hit, 0) + coalesce(idx_blks_hit, 0) + coalesce(toast_blks_hit, 0) + coalesce(tidx_blks_hit, 0) as blks_hit
                from pg_statio_user_tables
                where relname = 'player_percentile_value'
                """.trimIndent(),
            )
        val vacuumRunning = jdbcTemplate.queryForObject("select count(*) from pg_stat_progress_vacuum", Int::class.java)!!
        val valueAutovacuumCount =
            jdbcTemplate.queryForObject(
                "select autovacuum_count from pg_stat_user_tables where relname = 'player_percentile_value'",
                Long::class.java,
            )!!
        return PlayerPercentileMeasureStatsMark(
            blocksRead = (database["blks_read"] as Number).toLong(),
            blocksHit = (database["blks_hit"] as Number).toLong(),
            valueTableBlocksRead = (valueTable["blks_read"] as Number).toLong(),
            valueTableBlocksHit = (valueTable["blks_hit"] as Number).toLong(),
            vacuumRunning = vacuumRunning,
            valueAutovacuumCount = valueAutovacuumCount,
        )
    }

    private fun write(line: String) {
        log.info { line }
        Files.createDirectories(OUTPUT.parent)
        Files.writeString(OUTPUT, line + "\n", StandardOpenOption.CREATE, StandardOpenOption.APPEND, StandardOpenOption.SYNC)
    }

    companion object {
        private const val STATS_FLUSH_WAIT_MILLIS = 11_000L
        val OUTPUT: Path = Path.of("build", "measure", "player-percentile-measure.log").toAbsolutePath()
    }
}

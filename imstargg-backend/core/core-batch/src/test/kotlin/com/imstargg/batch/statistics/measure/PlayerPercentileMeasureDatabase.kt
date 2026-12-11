package com.imstargg.batch.statistics.measure

import org.springframework.jdbc.core.JdbcTemplate
import java.time.Duration
import java.time.Instant
import java.time.OffsetDateTime
import java.time.ZoneOffset

/**
 * 백분위 측정의 develop 테스트가 함께 쓰는 측정용 PostgreSQL(`percentile-measure-pg`, 포트 15432)의 설정과 자료의 모양.
 *
 * 테스트 프로필(test-db)은 H2 에 `ddl-auto: create` 다. 그대로 두면 측정 DB 의 테이블을 지우고 다시 만들므로 반드시 none 으로 덮는다.
 * DB 이름은 `MEASURE_DB`(기본 measure), 풀의 줄 수는 `MEASURE_SEED_ROWS`(기본 운영 풀의 줄 수) 환경 변수로 바꾼다. 연습용 DB 에 쓴다.
 */
object PlayerPercentileMeasureDatabase {
    const val DRIVER = "storage.datasource.core.driver-class-name=org.postgresql.Driver"
    const val JDBC_URL = "storage.datasource.core.jdbc-url=jdbc:postgresql://localhost:15432/\${MEASURE_DB:measure}"
    const val USERNAME = "storage.datasource.core.username=postgres"
    const val PASSWORD = "storage.datasource.core.password=measure"
    const val SOCKET_TIMEOUT = "storage.datasource.core.data-source-properties.socketTimeout=600"

    /** 운영(application-db.yml)과 같게 묶음 넣기를 여러 줄의 한 문장으로 바꾼다. 테스트 프로필에는 없다. */
    const val REWRITE_BATCHED_INSERTS = "storage.datasource.core.data-source-properties.reWriteBatchedInserts=true"
    const val DDL_AUTO = "spring.jpa.hibernate.ddl-auto=none"
    const val HBM2DDL_AUTO = "spring.jpa.properties.hibernate.hbm2ddl.auto=none"
    const val GENERATE_STATISTICS = "spring.jpa.properties.hibernate.generate_statistics=true"
    const val STATEMENT_INSPECTOR =
        "spring.jpa.properties.hibernate.session_factory.statement_inspector=" +
            "com.imstargg.batch.statistics.measure.PlayerPercentileMeasureStatementInspector"

    /** generate_statistics 가 세션마다 INFO 로 남기는 줄을 끈다. */
    const val QUIET_SESSION_METRICS = "logging.level.org.hibernate.engine.internal.StatisticalLoggingSessionEventListener=WARN"

    /** 운영 풀의 줄 수. 사용자가 2026-12-11 에 읽은 값이다(하루 약 18만씩 는다). */
    const val PRODUCTION_POOL_ROWS = 11_897_197L

    /** 한 시간치 스냅샷 줄 수. */
    const val SNAPSHOT_HOUR_ROWS = 18_000

    /** 다시 세기가 한 번에 읽는 값 줄 수(설정의 기본값). */
    const val RECOUNT_PAGE_SIZE = 5_000L

    val poolRows: Long = System.getenv("MEASURE_SEED_ROWS")?.toLong() ?: PRODUCTION_POOL_ROWS

    /** 고쳐 쓰기(player-percentile-churn.sql)의 기준 시각. 값 줄의 받은 시각은 모두 이때와 같거나 이르다. */
    val CHURN_BASE_AT: Instant = Instant.parse("2026-12-10T00:00:00Z")

    /** 스냅샷 두 시간치의 줄 사이 간격. 한 시간에 1.8만 줄이다. */
    val SNAPSHOT_INTERVAL: Duration = Duration.ofMillis(200)

    /** 앞 한 시간치 스냅샷은 [CHURN_BASE_AT] 부터, 가장 늦은 한 시간치는 여기부터다. 옮기기의 syncFrom 이다. */
    val LATEST_HOUR_FROM: Instant = CHURN_BASE_AT.plus(Duration.ofHours(1))

    /** 가장 늦은 스냅샷의 받은 시각. 옮긴 뒤의 지점이고 다시 세기의 기준 시각이다. */
    val REFERENCE_AT: Instant = LATEST_HOUR_FROM.plus(SNAPSHOT_INTERVAL.multipliedBy(SNAPSHOT_HOUR_ROWS - 1L))

    /** 시드가 넣는 값 줄의 받은 시각. 고쳐 쓰기가 모든 줄을 다시 적는다. */
    val SEED_RECEIVED_AT: Instant = CHURN_BASE_AT.minus(Duration.ofDays(60))

    const val DISTRIBUTION_TABLE = "player_percentile_measure_distribution"

    private val EXPECTED_TABLES =
        setOf(
            "collection_player_snapshot",
            "player_percentile_value",
            "player_percentile_checkpoint",
            DISTRIBUTION_TABLE,
        )

    /**
     * 측정 DB 에 붙었고 DDL 이 돌지 않았는지 본다. Hibernate 가 테이블을 만들었다면 엔티티 테이블이 더 있다.
     */
    fun assertMeasureDatabase(jdbcTemplate: JdbcTemplate) {
        val url = jdbcTemplate.dataSource!!.connection.use { it.metaData.url }
        check(url.startsWith("jdbc:postgresql://localhost:15432/")) { "측정 DB 가 아니다: $url" }
        val tables = jdbcTemplate.queryForList("select tablename from pg_tables where schemaname = 'public'", String::class.java).toSet()
        check(tables == EXPECTED_TABLES) { "측정 DB 의 테이블이 다르다(DDL 이 돌았을 수 있다): $tables" }
    }

    fun timestamptz(instant: Instant): OffsetDateTime = instant.atOffset(ZoneOffset.UTC)
}

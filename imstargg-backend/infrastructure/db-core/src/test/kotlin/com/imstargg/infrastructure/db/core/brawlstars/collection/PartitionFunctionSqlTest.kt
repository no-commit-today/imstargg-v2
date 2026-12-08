package com.imstargg.infrastructure.db.core.brawlstars.collection

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.ValueSource

class PartitionFunctionSqlTest {
    private val partitionManage = readResource("/partition-manage.sql")
    private val latestMigration = readResource("/db/migration/V261119f__add_stats_battle_team_player.sql")

    @ParameterizedTest
    @ValueSource(strings = ["create_partitions", "drop_old_partitions"])
    fun `마이그레이션의 파티션 함수는 partition-manage_sql 의 함수와 같다`(functionName: String) {
        assertThat(functionBlock(latestMigration, functionName))
            .isEqualTo(functionBlock(partitionManage, functionName))
    }

    @ParameterizedTest
    @ValueSource(strings = ["create_partitions", "drop_old_partitions"])
    fun `파티션 함수는 worker 의 쓰기 순서대로 테이블을 다룬다`(functionName: String) {
        val expected =
            listOf(
                "stats_rank_battle",
                "stats_rank_battle_team_player",
                "stats_result_battle",
                "stats_result_battle_team_player",
            )

        assertThat(tablesInLockOrder(functionBlock(partitionManage, functionName))).isEqualTo(expected)
        assertThat(tablesInLockOrder(functionBlock(latestMigration, functionName))).isEqualTo(expected)
    }

    private fun readResource(path: String): String = checkNotNull(javaClass.getResource(path)) { "리소스 없음: $path" }.readText()

    private fun functionBlock(
        sql: String,
        functionName: String,
    ): String {
        val start = sql.indexOf("CREATE OR REPLACE FUNCTION $functionName(")
        check(start >= 0) { "함수 없음: $functionName" }
        val end = sql.indexOf("\n$$;", start)
        check(end >= 0) { "함수 끝 없음: $functionName" }
        return sql.substring(start, end + "\n$$;".length)
    }

    private fun tablesInLockOrder(functionBlock: String): List<String> {
        val array =
            checkNotNull(Regex("""tables_in_lock_order text\[] := ARRAY\[([^]]*)]""").find(functionBlock)) {
                "tables_in_lock_order 선언 없음"
            }.groupValues[1]
        return Regex("""'([^']+)'""").findAll(array).map { it.groupValues[1] }.toList()
    }
}

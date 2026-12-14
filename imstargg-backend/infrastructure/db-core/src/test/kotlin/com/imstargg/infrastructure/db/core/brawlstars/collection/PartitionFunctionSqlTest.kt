package com.imstargg.infrastructure.db.core.brawlstars.collection

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.junit.jupiter.params.ParameterizedTest
import org.junit.jupiter.params.provider.ValueSource

class PartitionFunctionSqlTest {
    private val partitionManage = readResource("/partition-manage.sql")
    private val latestMigration = readResource("/db/migration/V261119f__add_stats_battle_team_player.sql")
    private val fullBattleMigration = readResource("/db/migration/V261214a__create_collection_full_battle.sql")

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

    @ParameterizedTest
    @ValueSource(strings = ["create_collection_full_battle_partitions", "drop_old_collection_full_battle_partitions"])
    fun `전체 수집 전투의 파티션 함수는 마이그레이션과 partition-manage_sql 이 같다`(functionName: String) {
        assertThat(functionBlock(fullBattleMigration, functionName))
            .isEqualTo(functionBlock(partitionManage, functionName))
    }

    @ParameterizedTest
    @ValueSource(strings = ["create_collection_full_battle_partitions", "drop_old_collection_full_battle_partitions"])
    fun `전체 수집 전투의 파티션 함수는 헤더 다음 팀원 줄의 차례로 테이블을 다룬다`(functionName: String) {
        val expected = listOf("collection_full_battle", "collection_full_battle_team_player")

        assertThat(tablesInLockOrder(functionBlock(partitionManage, functionName))).isEqualTo(expected)
        assertThat(tablesInLockOrder(functionBlock(fullBattleMigration, functionName))).isEqualTo(expected)
    }

    @Test
    fun `기존 파티션 함수는 전체 수집 전투의 테이블을 다루지 않는다`() {
        val expected =
            listOf(
                "stats_rank_battle",
                "stats_rank_battle_team_player",
                "stats_result_battle",
                "stats_result_battle_team_player",
            )

        listOf("create_partitions", "drop_old_partitions").forEach { functionName ->
            assertThat(tablesInLockOrder(functionBlock(partitionManage, functionName))).isEqualTo(expected)
        }
    }

    /**
     * 새 함수는 기존 함수의 사본이다. 사본이 따로 흘러가면 한쪽에만 고친 것이 생긴다.
     */
    @Test
    fun `전체 수집 전투의 파티션 함수는 테이블 배열만 빼면 기존 함수와 본문이 같다`() {
        mapOf(
            "create_partitions" to "create_collection_full_battle_partitions",
            "drop_old_partitions" to "drop_old_collection_full_battle_partitions",
        ).forEach { (existingName, fullBattleName) ->
            assertThat(bodyWithoutTables(functionBlock(partitionManage, fullBattleName), fullBattleName))
                .isEqualTo(bodyWithoutTables(functionBlock(partitionManage, existingName), existingName))
        }
    }

    private fun bodyWithoutTables(
        functionBlock: String,
        functionName: String,
    ): String =
        functionBlock
            .replace("FUNCTION $functionName(", "FUNCTION (")
            .lines()
            .filterNot { it.contains("tables_in_lock_order text[] :=") }
            .joinToString("\n")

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

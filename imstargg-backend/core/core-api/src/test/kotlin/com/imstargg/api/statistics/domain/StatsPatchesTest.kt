package com.imstargg.api.statistics.domain

import com.imstargg.core.enums.StatsType
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.Instant
import java.time.LocalDate

class StatsPatchesTest {
    @Test
    fun `다섯 유형 모두에 최근 전투 일시가 있는 패치만 선택할 수 있다`() {
        // given
        val patchDates =
            mapOf(
                1L to LocalDate.of(2026, 10, 1),
                2L to LocalDate.of(2026, 10, 15),
                3L to LocalDate.of(2026, 11, 1),
            )
        val checkpoints =
            allTypes(1L, Instant.parse("2026-10-10T00:00:00Z")) +
                // 네 유형만 있는 패치
                allTypes(2L, Instant.parse("2026-10-20T00:00:00Z")).drop(1) +
                // 다섯 줄 중 하나가 null 인 패치
                allTypes(3L, Instant.parse("2026-11-05T00:00:00Z")).map {
                    if (it.statsType == StatsType.BRAWLER_BATTLE_RANK) it.copy(lastBattleAt = null) else it
                }

        // when
        val result = StatsPatches.create(patchDates, checkpoints)

        // then
        assertThat(result.patches.map { it.id }).containsExactly(1L)
    }

    @Test
    fun `최근 업데이트는 다섯 값 중 가장 이른 값이다`() {
        // given
        val patchDates = mapOf(1L to LocalDate.of(2026, 10, 1))
        val checkpoints =
            listOf(
                checkpoint(patchId = 1L, statsType = StatsType.BRAWLER_BATTLE_RESULT, lastBattleAt = "2026-10-10T05:00:00Z"),
                checkpoint(patchId = 1L, statsType = StatsType.BRAWLER_BATTLE_RANK, lastBattleAt = "2026-10-10T04:00:00Z"),
                checkpoint(patchId = 1L, statsType = StatsType.BRAWLER_ENEMY_BATTLE_RESULT, lastBattleAt = "2026-10-10T03:00:00Z"),
                checkpoint(patchId = 1L, statsType = StatsType.BRAWLER_PAIR_BATTLE_RESULT, lastBattleAt = "2026-10-10T06:00:00Z"),
                checkpoint(patchId = 1L, statsType = StatsType.BRAWLER_TRIO_BATTLE_RESULT, lastBattleAt = "2026-10-10T07:00:00Z"),
            )

        // when
        val result = StatsPatches.create(patchDates, checkpoints)

        // then
        assertThat(result.patches.single().lastBattleAt).isEqualTo(Instant.parse("2026-10-10T03:00:00Z"))
    }

    @Test
    fun `최신순으로 3개까지만 최근 목록에 든다`() {
        // given
        val result = fourPatches()

        // then
        assertThat(result.patches.map { it.id }).containsExactly(4L, 3L, 2L, 1L)
        assertThat(result.recent().map { it.id }).containsExactly(4L, 3L, 2L)
    }

    @Test
    fun `3개 밖의 패치도 패치일로 찾는다`() {
        // given
        val result = fourPatches()

        // when
        val found = result.find(LocalDate.of(2026, 10, 1))

        // then
        assertThat(found?.id).isEqualTo(1L)
    }

    @Test
    fun `선택할 수 없는 패치는 찾지 못한다`() {
        // given
        val patchDates = mapOf(1L to LocalDate.of(2026, 10, 1), 2L to LocalDate.of(2026, 10, 15))
        val result = StatsPatches.create(patchDates, allTypes(1L, Instant.parse("2026-10-10T00:00:00Z")))

        // then
        assertThat(result.find(LocalDate.of(2026, 10, 15))).isNull()
        assertThat(result.find(LocalDate.of(2026, 1, 1))).isNull()
    }

    @Test
    fun `체크포인트는 있는데 패치가 지워졌으면 넣지 않는다`() {
        // given
        val result = StatsPatches.create(emptyMap(), allTypes(9L, Instant.parse("2026-10-10T00:00:00Z")))

        // then
        assertThat(result.patches).isEmpty()
    }

    @Test
    fun `음수 번호의 체크포인트는 무시한다`() {
        // given: 음수 번호는 재집계가 쌓다 만 임시 체크포인트다
        val patchDates = mapOf(2L to LocalDate.of(2026, 11, 11))
        val checkpoints =
            listOf(
                checkpoint(patchId = 2L, statsType = StatsType.BRAWLER_BATTLE_RESULT, lastBattleAt = "2026-11-20T05:00:00Z"),
                checkpoint(patchId = 2L, statsType = StatsType.BRAWLER_BATTLE_RANK, lastBattleAt = "2026-11-20T04:00:00Z"),
                checkpoint(patchId = 2L, statsType = StatsType.BRAWLER_ENEMY_BATTLE_RESULT, lastBattleAt = "2026-11-20T03:00:00Z"),
                checkpoint(patchId = 2L, statsType = StatsType.BRAWLER_PAIR_BATTLE_RESULT, lastBattleAt = "2026-11-20T06:00:00Z"),
                checkpoint(patchId = 2L, statsType = StatsType.BRAWLER_TRIO_BATTLE_RESULT, lastBattleAt = "2026-11-20T07:00:00Z"),
            ) + StatsPatches.REQUIRED_STATS_TYPES.map { StatsPatchCheckpoint(patchId = -2L, statsType = it, lastBattleAt = null) }

        // when
        val result = StatsPatches.create(patchDates, checkpoints)

        // then
        assertThat(result.patches.map { it.id }).containsExactly(2L)
        assertThat(result.patches.single().lastBattleAt).isEqualTo(Instant.parse("2026-11-20T03:00:00Z"))
    }

    @Test
    fun `필수 유형은 이름으로 적은 다섯이다`() {
        assertThat(StatsPatches.REQUIRED_STATS_TYPES).containsExactlyInAnyOrder(
            StatsType.BRAWLER_BATTLE_RESULT,
            StatsType.BRAWLER_BATTLE_RANK,
            StatsType.BRAWLER_ENEMY_BATTLE_RESULT,
            StatsType.BRAWLER_PAIR_BATTLE_RESULT,
            StatsType.BRAWLER_TRIO_BATTLE_RESULT,
        )
    }

    @Test
    fun `패치가 없으면 목록이 비어 있다`() {
        // when
        val result = StatsPatches.create(emptyMap(), emptyList())

        // then
        assertThat(result.patches).isEmpty()
        assertThat(result.recent()).isEmpty()
    }

    @Test
    fun `밴 유형의 체크포인트가 없어도 필수 다섯이 있으면 선택할 수 있다`() {
        val result = StatsPatches.create(mapOf(1L to LocalDate.of(2026, 11, 11)), allTypes(1L, Instant.parse("2026-11-20T00:00:00Z")))

        assertThat(result.patches.map { it.id }).containsExactly(1L)
    }

    @Test
    fun `밴 유형의 체크포인트만 있고 필수 다섯 중 하나가 없으면 선택할 수 없다`() {
        val at = Instant.parse("2026-11-20T00:00:00Z")
        val checkpoints =
            allTypes(1L, at).drop(1) + StatsPatchCheckpoint(patchId = 1L, statsType = StatsType.BRAWLER_BATTLE_BAN, lastBattleAt = at)

        assertThat(StatsPatches.create(mapOf(1L to LocalDate.of(2026, 11, 11)), checkpoints).patches).isEmpty()
    }

    @Test
    fun `밴 유형의 최근 전투 일시가 더 일러도 최근 업데이트는 필수 다섯 중 가장 이른 값이다`() {
        val at = Instant.parse("2026-12-13T00:00:00Z")
        val checkpoints =
            allTypes(1L, at) +
                StatsPatchCheckpoint(
                    patchId = 1L,
                    statsType = StatsType.BRAWLER_BATTLE_BAN,
                    lastBattleAt = Instant.parse("2026-11-13T00:00:00Z"),
                )

        val result = StatsPatches.create(mapOf(1L to LocalDate.of(2026, 11, 11)), checkpoints)

        assertThat(result.patches.single().lastBattleAt).isEqualTo(at)
    }

    @Test
    fun `필수 유형에 밴은 없다`() {
        assertThat(StatsPatches.REQUIRED_STATS_TYPES).doesNotContain(StatsType.BRAWLER_BATTLE_BAN)
    }

    private fun fourPatches(): StatsPatches {
        val patchDates =
            mapOf(
                // 일부러 id 순서와 날짜 순서를 섞는다
                2L to LocalDate.of(2026, 10, 15),
                4L to LocalDate.of(2026, 11, 11),
                1L to LocalDate.of(2026, 10, 1),
                3L to LocalDate.of(2026, 11, 1),
            )
        val checkpoints = patchDates.keys.flatMap { allTypes(it, Instant.parse("2026-11-20T00:00:00Z")) }
        return StatsPatches.create(patchDates, checkpoints)
    }

    private fun allTypes(
        patchId: Long,
        lastBattleAt: Instant,
    ): List<StatsPatchCheckpoint> =
        StatsPatches.REQUIRED_STATS_TYPES.map {
            StatsPatchCheckpoint(patchId = patchId, statsType = it, lastBattleAt = lastBattleAt)
        }

    private fun checkpoint(
        patchId: Long,
        statsType: StatsType,
        lastBattleAt: String,
    ) = StatsPatchCheckpoint(patchId = patchId, statsType = statsType, lastBattleAt = Instant.parse(lastBattleAt))
}

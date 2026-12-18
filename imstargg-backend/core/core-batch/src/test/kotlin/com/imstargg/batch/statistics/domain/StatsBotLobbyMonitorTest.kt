package com.imstargg.batch.statistics.domain

import com.imstargg.core.enums.BattleEventModeResultType
import com.imstargg.core.enums.CollectionEventModeType
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class StatsBotLobbyMonitorTest {
    private val monitor = StatsBotLobbyMonitor()

    private fun botDuo(
        rank: Int,
        names: Map<Int, String> = emptyMap(),
    ) = showdown(
        modeType = CollectionEventModeType.DUO_SHOWDOWN,
        teamTrophies = listOf(listOf(1500, 1500), listOf(1000, 1010), listOf(1020, 1030), listOf(1400, 1410), listOf(1600, 1610)),
        battleRank = rank,
        playerNames = names,
    )

    private fun realDuo(
        rank: Int,
        names: Map<Int, String> = emptyMap(),
    ) = showdown(
        modeType = CollectionEventModeType.DUO_SHOWDOWN,
        teamTrophies = listOf(listOf(1500, 1500), listOf(1000, 1010), listOf(1200, 1210), listOf(1400, 1410), listOf(1600, 1610)),
        battleRank = rank,
        playerNames = names,
    )

    private fun botSolo(rank: Int) =
        showdown(
            modeType = CollectionEventModeType.SOLO_SHOWDOWN,
            teamTrophies = listOf(listOf(1500)) + listOf(1000, 1010, 1020, 1030, 1040, 1200, 1400, 1600, 1800).map { listOf(it) },
            battleRank = rank,
        )

    private fun metric(name: String) = monitor.metrics().single { it.name == name }

    @Test
    fun `걸린 전투와 남은 전투의 1위 비율과 걸리는 비중을 모드별로 센다`() {
        listOf(botDuo(1), botDuo(2), realDuo(1), realDuo(3), realDuo(4), botSolo(1)).forEach { monitor.record(it) }

        assertThat(metric("듀오 걸린 전투 1위 비율")).extracting("count", "total").containsExactly(1L, 2L)
        assertThat(metric("듀오 남은 전투 1위 비율")).extracting("count", "total").containsExactly(1L, 3L)
        assertThat(metric("듀오 걸리는 비중")).extracting("count", "total").containsExactly(2L, 5L)
        assertThat(metric("솔로 걸린 전투 1위 비율")).extracting("count", "total").containsExactly(1L, 1L)
        assertThat(metric("트리오 걸리는 비중").total).isZero()
    }

    @Test
    fun `기본 이름 비율은 몰림 규칙에 걸린 로비의 수집자 팀 밖 2000 미만 슬롯에서 센다`() {
        // 슬롯 1·2 는 수집자 팀, 9·10 은 2000 이상이라 분모는 슬롯 3 ~ 8 이다
        monitor.record(
            showdown(
                modeType = CollectionEventModeType.DUO_SHOWDOWN,
                teamTrophies = listOf(listOf(1500, 1500), listOf(1000, 1010), listOf(1020, 1030), listOf(1400, 1410), listOf(2100, 2110)),
                playerNames = mapOf(2 to "Brawler", 3 to "Brawler", 9 to "Brawler"),
            ),
        )

        assertThat(metric("듀오 기본 이름 비율")).extracting("count", "total").containsExactly(1L, 6L)
    }

    @Test
    fun `기본 이름으로만 걸린 비중은 몰림 규칙에 걸리지 않은 로비에서 센다`() {
        listOf(realDuo(1, mapOf(3 to "Brawler")), realDuo(1), botDuo(1, mapOf(3 to "Brawler"))).forEach { monitor.record(it) }

        assertThat(metric("듀오 기본 이름으로만 걸린 비중")).extracting("count", "total").containsExactly(1L, 2L)
    }

    @Test
    fun `순위 불일치 비율은 적용 범위 안의 로비에서 센다`() {
        listOf(realDuo(1), realDuo(3), botDuo(2)).forEach { monitor.record(it) }

        assertThat(metric("듀오 순위 불일치 비율")).extracting("count", "total").containsExactly(2L, 3L)
    }

    @Test
    fun `적용 범위 밖 전투는 세지 않는다`() {
        monitor.record(
            showdown(
                modeType = CollectionEventModeType.DUO_SHOWDOWN,
                teamTrophies = botDuo(1).teams.map { team -> team.map { it.brawler.trophies } },
                type = "soloRanked",
            ),
        )
        monitor.record(showdown(CollectionEventModeType.SOLO_SHOWDOWN, listOf(listOf(1500)) + (0..7).map { listOf(1000 + it) }))

        assertThat(monitor.metrics()).allMatch { it.total == 0L }
    }

    @Test
    fun `지표는 솔로 듀오 트리오 순으로 모드마다 여섯 개이고 문턱은 스펙 값이다`() {
        assertThat(monitor.metrics().map { it.name }).containsExactly(
            "솔로 걸린 전투 1위 비율",
            "솔로 남은 전투 1위 비율",
            "솔로 걸리는 비중",
            "솔로 기본 이름 비율",
            "솔로 기본 이름으로만 걸린 비중",
            "솔로 순위 불일치 비율",
            "듀오 걸린 전투 1위 비율",
            "듀오 남은 전투 1위 비율",
            "듀오 걸리는 비중",
            "듀오 기본 이름 비율",
            "듀오 기본 이름으로만 걸린 비중",
            "듀오 순위 불일치 비율",
            "트리오 걸린 전투 1위 비율",
            "트리오 남은 전투 1위 비율",
            "트리오 걸리는 비중",
            "트리오 기본 이름 비율",
            "트리오 기본 이름으로만 걸린 비중",
            "트리오 순위 불일치 비율",
        )
        assertThat(metric("솔로 걸린 전투 1위 비율")).extracting("warnBelow", "minSample").containsExactly(0.50, 1000L)
        assertThat(metric("듀오 걸린 전투 1위 비율")).extracting("warnBelow", "minSample").containsExactly(0.70, 500L)
        assertThat(metric("트리오 걸린 전투 1위 비율")).extracting("warnBelow", "minSample").containsExactly(0.70, 300L)
        assertThat(metric("솔로 남은 전투 1위 비율")).extracting("warnAbove", "minSample").containsExactly(0.125, 2000L)
        assertThat(metric("듀오 남은 전투 1위 비율")).extracting("warnAbove", "minSample").containsExactly(0.24, 700L)
        assertThat(metric("트리오 남은 전투 1위 비율")).extracting("warnAbove", "minSample").containsExactly(0.31, 1000L)
        assertThat(metric("솔로 걸리는 비중")).extracting("warnBelow", "warnAbove").containsExactly(null, null)
        listOf("솔로", "듀오", "트리오").forEach { label ->
            assertThat(metric("$label 기본 이름 비율")).extracting("warnBelow", "minSample").containsExactly(0.50, 1000L)
            assertThat(metric("$label 기본 이름으로만 걸린 비중")).extracting("warnBelow", "warnAbove").containsExactly(null, null)
            assertThat(metric("$label 순위 불일치 비율")).extracting("warnAbove", "minSample").containsExactly(0.01, 300L)
        }
    }

    @Test
    fun `순위형 유형은 모두 지표에 세진다`() {
        // 새 순위형 유형을 SPECS 에 넣지 않거나 다른 유형으로 잘못 넣으면 그 유형의 전투는 record 에서 조용히 버려진다.
        // 정책의 판정 범위에서 빠진 유형도 여기서 함께 걸린다
        val uncounted =
            CollectionEventModeType.entries
                .filter { it.resultType == BattleEventModeResultType.RANK }
                .filter { type ->
                    val sut = StatsBotLobbyMonitor()
                    sut.record(showdown(type, List(type.teamCount) { List(type.teamSize) { 1000 } }))
                    sut.metrics().none { it.total > 0 }
                }

        assertThat(uncounted).describedAs("감시 지표에 세지지 않는 순위형 유형").isEmpty()
    }

    @Test
    fun `아무것도 기록하지 않아도 summary 와 metrics 가 예외 없이 나온다`() {
        assertThat(monitor.metrics()).noneMatch { it.isWarning }
        assertThat(monitor.summary()).startsWith("솔로 걸린 전투 1위 비율 - (")
    }
}

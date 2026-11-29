package com.imstargg.core.batch.job.statistics.patch

import com.imstargg.core.enums.StatsType
import org.springframework.beans.factory.annotation.Value
import java.time.LocalDate

/**
 * 재집계 잡의 실행 인자. `support/parameter/DateJobParameter` 와 같은 방식(@JobScope 빈, `#{jobParameters[…]}`)으로 받는다.
 *
 * @JobScope 빈은 CGLIB 프록시로 주입되므로 프록시를 거쳐 부르는 멤버는 모두 open 이다.
 * final 메서드는 실행 중인 잡의 인자 객체가 아니라 프록시 인스턴스에서 돈다.
 */
open class PatchStatsRebuildJobParameter {
    @set:Value("#{jobParameters['$PATCH_DATE_KEY']}")
    open var patchDate: LocalDate? = null

    @set:Value("#{jobParameters['$STATS_TYPE_KEY']}")
    open var statsType: String? = null

    /**
     * 재집계할 유형. [statsType] 이 없으면 [StatsType] 의 선언 순서대로 다섯 유형, 있으면 그 하나다.
     * 모르는 이름이면 [IllegalArgumentException] 이다. 어느 유형도 재집계하기 전에 스텝이 실패한다.
     */
    open fun statsTypes(): List<StatsType> {
        val name = statsType ?: return StatsType.entries
        return listOf(requireNotNull(StatsType.entries.find { it.name == name }) { "모르는 통계 유형이다. statsType=$name" })
    }

    companion object {
        const val PATCH_DATE_KEY = "patchDate"
        const val STATS_TYPE_KEY = "statsType"
    }
}

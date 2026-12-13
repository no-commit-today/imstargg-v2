package com.imstargg.batch.statistics.job.percentile

import org.springframework.beans.factory.annotation.Value
import java.time.Instant
import java.time.format.DateTimeParseException

/**
 * 백분위 잡의 실행 인자. `PatchStatsRebuildJobParameter` 와 같은 방식(@JobScope 빈, `#{jobParameters[…]}`)으로 받는다.
 * 운영은 인자를 문자열로 넘기므로 문자열로 받고, 검증기와 같은 함수([parseSyncFrom] · [parseOverwrite])로 읽는다.
 *
 * @JobScope 빈은 CGLIB 프록시로 주입되므로 프록시를 거쳐 부르는 멤버는 모두 open 이다.
 * final 메서드는 실행 중인 잡의 인자 객체가 아니라 프록시 인스턴스에서 돈다.
 */
open class PlayerPercentileJobParameter {
    @set:Value("#{jobParameters['$SYNC_FROM_KEY']}")
    open var syncFromValue: String? = null

    @set:Value("#{jobParameters['$OVERWRITE_KEY']}")
    open var overwriteValue: String? = null

    /** 되돌려 옮기는 시작. 없으면 null 이다(지점에서 옮긴다). */
    open fun syncFrom(): Instant? = syncFromValue?.let { parseSyncFrom(it) }

    /** 받은 시각이 같은 값 줄도 고쳐 쓰는가. 없으면 false 다. */
    open fun isOverwrite(): Boolean = overwriteValue?.let { parseOverwrite(it) } ?: false

    companion object {
        const val SYNC_FROM_KEY = "syncFrom"
        const val OVERWRITE_KEY = "overwrite"

        /** ISO-8601 일시(`2026-12-11T00:00:00Z`). 형식이 틀리면 [IllegalArgumentException] 이다. */
        fun parseSyncFrom(value: String): Instant =
            try {
                Instant.parse(value)
            } catch (e: DateTimeParseException) {
                throw IllegalArgumentException("syncFrom 은 ISO-8601 일시(예: 1970-01-01T00:00:00Z)여야 한다. syncFrom=$value", e)
            }

        /** `true` 나 `false` 만 받는다. 다른 값을 false 로 읽으면 되돌려 덮어쓰려던 실행이 조용히 평소처럼 돈다. */
        fun parseOverwrite(value: String): Boolean =
            when (value) {
                "true" -> true
                "false" -> false
                else -> throw IllegalArgumentException("overwrite 는 true 나 false 여야 한다. overwrite=$value")
            }
    }
}

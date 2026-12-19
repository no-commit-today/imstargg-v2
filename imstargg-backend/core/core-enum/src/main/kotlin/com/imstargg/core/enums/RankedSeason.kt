package com.imstargg.core.enums

import java.time.Clock
import java.time.DayOfWeek
import java.time.OffsetDateTime
import java.time.temporal.TemporalAdjusters

class RankedSeason private constructor(
    val id: Int,
    val startAt: OffsetDateTime,
    val endAt: OffsetDateTime,
) {
    fun next(): RankedSeason {
        val nextMonthThirdThursday =
            endAt
                .plusMonths(1)
                .withDayOfMonth(1)
                .with(TemporalAdjusters.dayOfWeekInMonth(3, DayOfWeek.THURSDAY))
        return RankedSeason(id = id + 1, startAt = endAt.plusDays(1), endAt = nextMonthThirdThursday.minusDays(1))
    }

    companion object {
        /** 공식 id 를 50 한 점에서 거꾸로 센 추정이다. */
        const val FIRST_ID = 31

        fun createFirst(): RankedSeason =
            RankedSeason(
                id = FIRST_ID,
                startAt = OffsetDateTime.parse("2025-02-25T18:00:00+09:00"),
                endAt = OffsetDateTime.parse("2025-04-16T18:00:00+09:00"),
            )

        fun of(time: OffsetDateTime): RankedSeason {
            val first = createFirst()
            require(!time.isBefore(first.startAt)) {
                "time must not be before the first season start: ${first.startAt}"
            }
            var season = first
            while (time.isAfter(season.endAt)) {
                season = season.next()
            }
            return season
        }

        fun current(clock: Clock): RankedSeason = of(OffsetDateTime.now(clock))

        fun all(clock: Clock): List<RankedSeason> {
            val endId = current(clock).id
            val list = mutableListOf<RankedSeason>()
            var season = createFirst()
            while (season.id < endId) {
                list += season
                season = season.next()
            }
            list += season
            return list
        }

        /** 요청의 시즌 id 를 시즌으로 바꾼다. id 가 없으면 현재 시즌, 첫 시즌 앞이거나 현재 시즌 뒤면 null 이다. */
        fun resolve(
            id: Int?,
            clock: Clock,
        ): RankedSeason? {
            if (id == null) return current(clock)
            return all(clock).find { it.id == id }
        }
    }
}

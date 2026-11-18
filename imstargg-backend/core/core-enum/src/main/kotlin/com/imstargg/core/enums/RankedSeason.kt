package com.imstargg.core.enums

import java.time.Clock
import java.time.DayOfWeek
import java.time.OffsetDateTime
import java.time.temporal.TemporalAdjusters

/** 공식 시즌 id 로 식별하는 경쟁전 시즌. */
sealed class RankedSeason {
    abstract val id: Int

    /** 경쟁전 2.0 이전 시즌. id 만 안다. */
    class V1 private constructor(
        override val id: Int,
    ) : RankedSeason() {
        companion object {
            const val FIRST_ID = 1

            /** 공식 id 를 50 한 점에서 거꾸로 센 추정이다. */
            const val LAST_ID = V2.FIRST_ID - 1

            fun ofId(id: Int): V1 {
                require(id in FIRST_ID..LAST_ID) { "Invalid RankedSeason.V1 id: $id" }
                return V1(id)
            }
        }
    }

    /** 경쟁전 2.0 시즌. */
    class V2 private constructor(
        override val id: Int,
        val startAt: OffsetDateTime,
        val endAt: OffsetDateTime,
    ) : RankedSeason() {
        val number: Int = (id - FIRST_ID) / MONTHS_PER_NUMBER + 1
        val month: Int = (id - FIRST_ID) % MONTHS_PER_NUMBER + 1

        fun next(): V2 {
            val nextMonthThirdThursday =
                endAt
                    .plusMonths(1)
                    .withDayOfMonth(1)
                    .with(TemporalAdjusters.dayOfWeekInMonth(3, DayOfWeek.THURSDAY))
            return V2(id + 1, endAt.plusDays(1), nextMonthThirdThursday.minusDays(1))
        }

        fun isLast(clock: Clock): Boolean = OffsetDateTime.now(clock).isAfter(endAt)

        companion object {
            /** 공식 id 를 50 한 점에서 거꾸로 센 추정이다. */
            const val FIRST_ID = 31
            const val MONTHS_PER_NUMBER = 4

            fun createFirst(): V2 =
                V2(
                    id = FIRST_ID,
                    startAt = OffsetDateTime.parse("2025-02-25T18:00:00+09:00"),
                    endAt = OffsetDateTime.parse("2025-04-16T18:00:00+09:00"),
                )

            fun of(time: OffsetDateTime): V2 {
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

            fun current(clock: Clock): V2 = of(OffsetDateTime.now(clock))

            fun all(clock: Clock): List<V2> {
                val endId = current(clock).id
                val list = mutableListOf<V2>()
                var season = createFirst()
                while (season.id < endId) {
                    list += season
                    season = season.next()
                }
                list += season
                return list
            }

            fun ofId(id: Int): V2 {
                require(id in FIRST_ID..MAX_ID) { "Invalid RankedSeason.V2 id: $id" }
                var season = createFirst()
                while (season.id < id) {
                    season = season.next()
                }
                return season
            }
        }
    }

    companion object {
        /** 계산이 끝없이 돌지 않게 하는 상한이다(100년치). */
        const val MAX_ID = 1230

        fun ofId(id: Int): RankedSeason {
            require(id in V1.FIRST_ID..MAX_ID) { "Invalid RankedSeason id: $id" }
            return if (id < V2.FIRST_ID) V1.ofId(id) else V2.ofId(id)
        }
    }
}

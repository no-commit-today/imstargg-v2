package com.imstargg.core.enums

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Nested
import org.junit.jupiter.api.Test

class StatsTierRangeTest {
    @Nested
    inner class ResolveAll {
        @Nested
        inner class `일반 전투` {
            @Test
            fun `트로피 999이면 빈 리스트를 반환한다`() {
                // when
                val result = StatsTierRange.resolveAll(BattleType.RANKED, 999)

                // then
                assertThat(result).isEmpty()
            }

            @Test
            fun `트로피 1000이면 TROPHY_1000_PLUS만 반환한다`() {
                // when
                val result = StatsTierRange.resolveAll(BattleType.RANKED, 1000)

                // then
                assertThat(result).containsExactly(StatsTierRange.TROPHY_1000_PLUS)
            }

            @Test
            fun `트로피 1499이면 TROPHY_1000_PLUS만 반환한다`() {
                // when
                val result = StatsTierRange.resolveAll(BattleType.RANKED, 1499)

                // then
                assertThat(result).containsExactly(StatsTierRange.TROPHY_1000_PLUS)
            }

            @Test
            fun `트로피 1500이면 TROPHY_1000_PLUS와 TROPHY_1500_PLUS를 반환한다`() {
                // when
                val result = StatsTierRange.resolveAll(BattleType.CHALLENGE, 1500)

                // then
                assertThat(result).containsExactly(
                    StatsTierRange.TROPHY_1000_PLUS,
                    StatsTierRange.TROPHY_1500_PLUS,
                )
            }

            @Test
            fun `트로피 1999이면 TROPHY_1000_PLUS와 TROPHY_1500_PLUS를 반환한다`() {
                // when
                val result = StatsTierRange.resolveAll(BattleType.RANKED, 1999)

                // then
                assertThat(result).containsExactly(
                    StatsTierRange.TROPHY_1000_PLUS,
                    StatsTierRange.TROPHY_1500_PLUS,
                )
            }

            @Test
            fun `트로피 2000이면 TROPHY_2000_PLUS까지 반환한다`() {
                // when
                val result = StatsTierRange.resolveAll(BattleType.RANKED, 2000)

                // then
                assertThat(result).containsExactly(
                    StatsTierRange.TROPHY_1000_PLUS,
                    StatsTierRange.TROPHY_1500_PLUS,
                    StatsTierRange.TROPHY_2000_PLUS,
                )
            }

            @Test
            fun `트로피 2499이면 TROPHY_2000_PLUS까지 반환한다`() {
                // when
                val result = StatsTierRange.resolveAll(BattleType.RANKED, 2499)

                // then
                assertThat(result).containsExactly(
                    StatsTierRange.TROPHY_1000_PLUS,
                    StatsTierRange.TROPHY_1500_PLUS,
                    StatsTierRange.TROPHY_2000_PLUS,
                )
            }

            @Test
            fun `트로피 2500이면 TROPHY_2500_PLUS까지 반환한다`() {
                // when
                val result = StatsTierRange.resolveAll(BattleType.RANKED, 2500)

                // then
                assertThat(result).containsExactly(
                    StatsTierRange.TROPHY_1000_PLUS,
                    StatsTierRange.TROPHY_1500_PLUS,
                    StatsTierRange.TROPHY_2000_PLUS,
                    StatsTierRange.TROPHY_2500_PLUS,
                )
            }

            @Test
            fun `트로피 2999이면 TROPHY_2500_PLUS까지 반환한다`() {
                // when
                val result = StatsTierRange.resolveAll(BattleType.RANKED, 2999)

                // then
                assertThat(result).containsExactly(
                    StatsTierRange.TROPHY_1000_PLUS,
                    StatsTierRange.TROPHY_1500_PLUS,
                    StatsTierRange.TROPHY_2000_PLUS,
                    StatsTierRange.TROPHY_2500_PLUS,
                )
            }

            @Test
            fun `트로피 3000이면 모든 트로피 tierRange를 반환한다`() {
                // when
                val result = StatsTierRange.resolveAll(BattleType.RANKED, 3000)

                // then
                assertThat(result).containsExactly(
                    StatsTierRange.TROPHY_1000_PLUS,
                    StatsTierRange.TROPHY_1500_PLUS,
                    StatsTierRange.TROPHY_2000_PLUS,
                    StatsTierRange.TROPHY_2500_PLUS,
                    StatsTierRange.TROPHY_3000_PLUS,
                )
            }
        }

        @Nested
        inner class `경쟁전 전투` {
            @Test
            fun `MYTHIC_1 미만이면 빈 리스트를 반환한다`() {
                // when
                val result = StatsTierRange.resolveAll(BattleType.SOLO_RANKED, RankedRank.DIAMOND_3.value)

                // then
                assertThat(result).isEmpty()
            }

            @Test
            fun `MYTHIC_1이면 RANKED_MYTHIC_PLUS만 반환한다`() {
                // when
                val result = StatsTierRange.resolveAll(BattleType.SOLO_RANKED, RankedRank.MYTHIC_1.value)

                // then
                assertThat(result).containsExactly(StatsTierRange.RANKED_MYTHIC_PLUS)
            }

            @Test
            fun `LEGENDARY_1이면 MYTHIC_PLUS와 LEGENDARY_PLUS를 반환한다`() {
                // when
                val result = StatsTierRange.resolveAll(BattleType.SOLO_RANKED, RankedRank.LEGENDARY_1.value)

                // then
                assertThat(result).containsExactly(
                    StatsTierRange.RANKED_MYTHIC_PLUS,
                    StatsTierRange.RANKED_LEGENDARY_PLUS,
                )
            }

            @Test
            fun `MASTERS_1이면 모든 경쟁전 tierRange를 반환한다`() {
                // when
                val result = StatsTierRange.resolveAll(BattleType.SOLO_RANKED, RankedRank.MASTERS_1.value)

                // then
                assertThat(result).containsExactly(
                    StatsTierRange.RANKED_MYTHIC_PLUS,
                    StatsTierRange.RANKED_LEGENDARY_PLUS,
                    StatsTierRange.RANKED_MASTERS_PLUS,
                )
            }

            @Test
            fun `PRO이면 모든 경쟁전 tierRange를 반환한다`() {
                // when
                val result = StatsTierRange.resolveAll(BattleType.SOLO_RANKED, RankedRank.PRO.value)

                // then
                assertThat(result).containsExactly(
                    StatsTierRange.RANKED_MYTHIC_PLUS,
                    StatsTierRange.RANKED_LEGENDARY_PLUS,
                    StatsTierRange.RANKED_MASTERS_PLUS,
                )
            }
        }

        @Nested
        inner class `경쟁전에는 트로피 구간이 없다` {
            @Test
            fun `SOLO_RANKED 결과에 TROPHY_ 구간이 없다`() {
                // when
                val result = StatsTierRange.resolveAll(BattleType.SOLO_RANKED, RankedRank.PRO.value)

                // then
                assertThat(result.map { it.name }).noneMatch { it.startsWith("TROPHY_") }
            }
        }
    }

    @Nested
    inner class `가장 낮은 구간은 수집 하한에서 시작한다` {
        @Test
        fun `트로피 구간은 MIN_TROPHY 부터다`() {
            // when
            val below = StatsTierRange.resolveAll(BattleType.RANKED, CollectionEventModeType.MIN_TROPHY - 1)
            val floor = StatsTierRange.resolveAll(BattleType.RANKED, CollectionEventModeType.MIN_TROPHY)

            // then
            assertThat(below).isEmpty()
            assertThat(floor).containsExactly(StatsTierRange.TROPHY_1000_PLUS)
        }

        @Test
        fun `경쟁전 구간은 MIN_RANKED_RANK 부터다`() {
            // when
            val below = StatsTierRange.resolveAll(BattleType.SOLO_RANKED, CollectionEventModeType.MIN_RANKED_RANK.value - 1)
            val floor = StatsTierRange.resolveAll(BattleType.SOLO_RANKED, CollectionEventModeType.MIN_RANKED_RANK.value)

            // then
            assertThat(below).isEmpty()
            assertThat(floor).containsExactly(StatsTierRange.RANKED_MYTHIC_PLUS)
        }
    }

    @Test
    fun `경쟁전 구간 셋만 경쟁전이다`() {
        assertThat(StatsTierRange.entries.filter { it.isRanked() }).containsExactly(
            StatsTierRange.RANKED_MYTHIC_PLUS,
            StatsTierRange.RANKED_LEGENDARY_PLUS,
            StatsTierRange.RANKED_MASTERS_PLUS,
        )
    }

    @Test
    fun `entries 의 순서는 트로피 구간 다섯 다음 경쟁전 구간 셋이다`() {
        assertThat(StatsTierRange.entries).containsExactly(
            StatsTierRange.TROPHY_1000_PLUS,
            StatsTierRange.TROPHY_1500_PLUS,
            StatsTierRange.TROPHY_2000_PLUS,
            StatsTierRange.TROPHY_2500_PLUS,
            StatsTierRange.TROPHY_3000_PLUS,
            StatsTierRange.RANKED_MYTHIC_PLUS,
            StatsTierRange.RANKED_LEGENDARY_PLUS,
            StatsTierRange.RANKED_MASTERS_PLUS,
        )
    }
}

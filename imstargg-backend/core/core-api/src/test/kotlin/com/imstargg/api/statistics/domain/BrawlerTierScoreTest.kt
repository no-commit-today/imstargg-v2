package com.imstargg.api.statistics.domain

import com.imstargg.api.brawlstars.domain.BrawlStarsId
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Nested
import org.junit.jupiter.api.Test

class BrawlerTierScoreTest {
    private val average = count(5000, 5000)

    /** 입력 순서대로 브롤러 ID 0, 1, 2 … 를 붙여 점수를 낸다. */
    private fun create(vararg counts: ResultCount): List<BrawlerTierScore> {
        val scores =
            BrawlerTierScore.create(
                counts.withIndex().associate { (index, count) -> BrawlStarsId(index.toLong()) to count },
            )
        return counts.indices.map { scores.getValue(BrawlStarsId(it.toLong())) }
    }

    private fun count(
        victory: Long,
        defeat: Long,
        draw: Long = 0,
    ) = ResultCount(victoryCount = victory, defeatCount = defeat, drawCount = draw)

    private fun score(
        value: Int,
        tier: StatsTier?,
    ) = BrawlerTierScore(value = value, tier = tier)

    private val b50 = score(50, StatsTier.B)

    @Nested
    inner class Create {
        @Test
        fun `모두 같으면 50점 B 다`() {
            assertThat(create(count(500, 500), count(500, 500), count(500, 500))).containsExactly(b50, b50, b50)
        }

        @Test
        fun `인기만 높으면 54점이고 B 에 머문다`() {
            val small = count(500, 500)
            assertThat(create(count(50000, 50000), small, small, small, small))
                .containsExactly(score(54, StatsTier.B), b50, b50, b50, b50)
        }

        @Test
        fun `인기만 낮으면 46점이고 B 에 머문다`() {
            assertThat(create(count(150, 150), average, average, average, average))
                .containsExactly(score(46, StatsTier.B), b50, b50, b50, b50)
        }

        @Test
        fun `픽률이 같으면 승률 차이만으로 S 부터 D 까지 갈린다`() {
            assertThat(create(count(5600, 4400), count(5300, 4700), average, count(4700, 5300), count(4400, 5600)))
                .containsExactly(
                    score(62, StatsTier.S),
                    score(56, StatsTier.A),
                    b50,
                    score(44, StatsTier.C),
                    score(38, StatsTier.D),
                )
        }

        @Test
        fun `픽률이 중앙값의 2배면 가산이 더해진다`() {
            // 승률 55% 의 수축 승률은 54.93% 라 가산 없이는 60점이다. 가산 +2.2 로 62점이 된다.
            assertThat(create(count(11000, 9000), average, average, average, count(4000, 6000)))
                .containsExactly(score(62, StatsTier.S), b50, b50, b50, score(31, StatsTier.D))
        }

        @Test
        fun `전투 수가 200 미만이면 점수는 있고 티어는 없다`() {
            assertThat(create(count(120, 79), count(120, 80), average, average, average))
                .containsExactly(score(54, null), score(54, StatsTier.B), b50, b50, b50)
        }

        @Test
        fun `표본이 적으면 승률이 높아도 티어가 없다`() {
            assertThat(create(count(90, 10), average, average, average, average))
                .containsExactly(score(66, null), b50, b50, b50, b50)
        }

        @Test
        fun `브롤러 수가 짝수면 중앙값은 가운데 두 값의 평균이다`() {
            assertThat(create(count(1000, 1000), count(2000, 2000), count(3000, 3000), count(6000, 6000)))
                .containsExactly(
                    score(47, StatsTier.B),
                    score(49, StatsTier.B),
                    score(51, StatsTier.B),
                    score(53, StatsTier.B),
                )
        }

        @Test
        fun `무승부는 전투 수에 들어간다`() {
            assertThat(
                create(count(victory = 400, defeat = 400, draw = 200), count(500, 500), count(500, 500)),
            ).containsExactly(b50, b50, b50)
        }

        @Test
        fun `전투 수가 0 인 항목의 가산은 -4 다`() {
            assertThat(create(count(0, 0), count(500, 500), count(500, 500)))
                .containsExactly(score(46, null), b50, b50)
        }

        @Test
        fun `중앙값은 전투 수가 200 이상인 브롤러만으로 낸다`() {
            // 표본이 적은 셋까지 넣은 중앙값(100)으로 가산을 내면 앞의 둘이 모두 54점이 된다
            val short = count(50, 50)
            assertThat(create(count(500, 500), count(1500, 1500), short, short, short))
                .containsExactly(
                    score(48, StatsTier.B),
                    score(51, StatsTier.B),
                    score(46, null),
                    score(46, null),
                    score(46, null),
                )
        }

        @Test
        fun `전투 수가 200 이면 중앙값에 들어가고 199 면 빠진다`() {
            assertThat(create(count(100, 100), count(450, 450)))
                .containsExactly(score(47, StatsTier.B), score(52, StatsTier.B))
            assertThat(create(count(100, 99), count(450, 450)))
                .containsExactly(score(47, null), b50)
        }

        @Test
        fun `전투 수 250 은 중앙값에 들어간다`() {
            // 250·1000·4000 의 중앙값은 1000 이라 1000 의 가산이 0 이다(250 이 빠지면 중앙값이 2500 이라 47점이 된다)
            assertThat(create(count(125, 125), count(500, 500), count(2000, 2000)))
                .containsExactly(score(47, StatsTier.B), b50, score(53, StatsTier.B))
        }

        @Test
        fun `전투 수가 200 이상인 브롤러가 없으면 가산은 0 이다`() {
            // 전투 수가 0 인 항목도 -4 가 아니라 0 이다
            assertThat(create(count(90, 90), count(90, 90), count(25, 25), count(0, 0)))
                .containsExactly(score(50, null), score(50, null), score(50, null), score(50, null))
        }

        @Test
        fun `브롤러가 하나면 50점 B 다`() {
            assertThat(create(count(5500, 4500))).containsExactly(b50)
        }

        @Test
        fun `빈 입력은 빈 결과다`() {
            assertThat(BrawlerTierScore.create(emptyMap())).isEmpty()
        }

        @Test
        fun `무승부뿐이면 모두 50점이다`() {
            assertThat(
                create(count(victory = 0, defeat = 0, draw = 500), count(victory = 0, defeat = 0, draw = 500)),
            ).containsExactly(b50, b50)
        }

        @Test
        fun `점수는 0 아래로 내려가지 않는다`() {
            val s69 = score(69, StatsTier.S)
            assertThat(create(count(100, 9900), average, average, average, average))
                .containsExactly(score(0, StatsTier.D), s69, s69, s69, s69)
        }
    }

    @Nested
    inner class TierOf {
        @Test
        fun `점수 경계는 60 55 45 40 이다`() {
            val tiers =
                listOf(60, 59, 55, 54, 45, 44, 40, 39, 0)
                    .map { BrawlerTierScore.tierOf(value = it, battleCount = 200) }
            assertThat(tiers).containsExactly(
                StatsTier.S,
                StatsTier.A,
                StatsTier.A,
                StatsTier.B,
                StatsTier.B,
                StatsTier.C,
                StatsTier.C,
                StatsTier.D,
                StatsTier.D,
            )
        }

        @Test
        fun `전투 수가 200 미만이면 티어가 없다`() {
            assertThat(BrawlerTierScore.tierOf(value = 70, battleCount = 199)).isNull()
            assertThat(BrawlerTierScore.tierOf(value = 70, battleCount = 200)).isEqualTo(StatsTier.S)
        }
    }
}

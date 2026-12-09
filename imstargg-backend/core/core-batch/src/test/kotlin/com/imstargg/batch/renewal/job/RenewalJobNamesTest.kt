package com.imstargg.batch.renewal.job

import com.imstargg.batch.renewal.implement.RenewalJobNames
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class RenewalJobNamesTest {
    @Test
    fun `태스크가 쓰는 스텝 이름은 잡 구성이 만드는 이름 그대로다`() {
        assertThat(RenewalJobNames.PLAYER_RANKING_RENEWAL_STEP).isEqualTo("playerRankingRenewalStep")
    }
}

package com.imstargg.batch.statistics.job.ownership

import com.imstargg.batch.statistics.implement.StatsJobNames
import com.imstargg.batch.statistics.job.percentile.PlayerPercentileJobConfig
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class StatsJobNamesTest {
    @Test
    fun `잡 이름은 운영 CronJob 이 부르는 이름 그대로다`() {
        assertThat(BrawlerItemOwnershipStatsJobConfig.JOB_NAME).isEqualTo("brawlerItemOwnershipStatsJob")
        assertThat(StatsJobNames.BRAWLER_ITEM_OWNERSHIP_STATS_JOB).isEqualTo("brawlerItemOwnershipStatsJob")
        assertThat(PlayerPercentileJobConfig.JOB_NAME).isEqualTo("playerPercentileJob")
        assertThat(StatsJobNames.PLAYER_PERCENTILE_JOB).isEqualTo("playerPercentileJob")
    }
}

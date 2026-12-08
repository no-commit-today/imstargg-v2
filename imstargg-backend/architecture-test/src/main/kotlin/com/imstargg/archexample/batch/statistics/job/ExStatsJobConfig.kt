package com.imstargg.archexample.batch.statistics.job

import com.imstargg.archexample.batch.statistics.implement.ExStatsTask

class ExStatsJobConfig(
    private val task: ExStatsTask,
) {
    companion object {
        const val JOB_NAME = "exStatsJob"
    }
}

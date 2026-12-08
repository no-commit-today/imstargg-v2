package com.imstargg.archexample.batch.statistics.implement

import com.imstargg.archexample.batch.statistics.job.ExStatsJobConfig

class ExStatsWriter {
    fun jobName(): String = ExStatsJobConfig.JOB_NAME
}

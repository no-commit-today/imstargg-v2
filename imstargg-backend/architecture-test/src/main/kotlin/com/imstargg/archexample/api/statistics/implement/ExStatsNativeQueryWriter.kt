package com.imstargg.archexample.api.statistics.implement

class ExStatsNativeQueryWriter(
    private val runner: Runner,
) {
    fun run(): String = runner.createNativeQuery("update ex_brawler set name = ''")

    fun interface Runner {
        fun createNativeQuery(sql: String): String
    }
}

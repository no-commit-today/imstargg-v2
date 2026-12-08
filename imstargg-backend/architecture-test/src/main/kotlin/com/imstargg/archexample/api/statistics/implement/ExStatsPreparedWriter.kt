package com.imstargg.archexample.api.statistics.implement

class ExStatsPreparedWriter(
    private val connection: Connection,
) {
    fun run(): String = connection.prepareStatement("update ex_brawler set name = ''")

    fun interface Connection {
        fun prepareStatement(sql: String): String
    }
}

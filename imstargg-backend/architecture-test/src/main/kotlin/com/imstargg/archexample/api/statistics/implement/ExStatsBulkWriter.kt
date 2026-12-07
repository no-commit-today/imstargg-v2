package com.imstargg.archexample.api.statistics.implement

import org.springframework.jdbc.core.JdbcTemplate

class ExStatsBulkWriter(
    private val jdbcTemplate: JdbcTemplate,
) {
    fun reset(): Int = jdbcTemplate.update("update ex_brawler set name = ''")
}

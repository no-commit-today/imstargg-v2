package com.imstargg.archexample.api.statistics.implement

import com.querydsl.jpa.impl.JPAUpdateClause

class ExStatsClauseWriter(
    private val clause: JPAUpdateClause,
) {
    fun run(): Long = clause.execute()
}

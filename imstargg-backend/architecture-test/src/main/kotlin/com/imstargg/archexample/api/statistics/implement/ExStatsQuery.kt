package com.imstargg.archexample.api.statistics.implement

import com.querydsl.core.types.dsl.PathBuilder
import com.querydsl.jpa.impl.JPAQueryFactory

class ExStatsQuery(
    private val queryFactory: JPAQueryFactory,
) {
    fun names(): List<String> {
        val brawler = PathBuilder(Any::class.java, "brawler")
        return queryFactory
            .select(brawler.getString("name"))
            .from(brawler)
            .fetch()
    }
}

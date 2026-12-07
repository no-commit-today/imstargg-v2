package com.imstargg.archexample.api.statistics.implement

import com.querydsl.core.types.dsl.PathBuilder
import com.querydsl.jpa.impl.JPAQueryFactory

class ExStatsEraser(
    private val queryFactory: JPAQueryFactory,
) {
    fun eraseAll(): Long {
        val brawler = PathBuilder(Any::class.java, "brawler")
        return queryFactory
            .delete(brawler)
            .execute()
    }
}

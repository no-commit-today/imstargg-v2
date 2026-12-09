package com.imstargg.batch.support.querydsl

import com.querydsl.core.types.dsl.NumberPath
import com.querydsl.jpa.impl.JPAQuery
import com.querydsl.jpa.impl.JPAQueryFactory
import jakarta.persistence.EntityManager

/**
 * 키셋(`afterId < id <= idCap`)으로 한 쪽씩 읽어 [consume] 에 넘긴다.
 *
 * 키셋 조건(`id > lastId`, `id <= idCap`, `order by id asc`, `limit`)은 여기서 붙인다 — [baseQuery] 는 from/where 만 담는다.
 * 쪽을 읽기 전마다 영속성 컨텍스트를 비우고, 빈 쪽은 넘기지 않는다(빈 쪽을 만나면 끝난다).
 * [consume] 안에서 같은 [entityManager] 로 더 조회해도 된다.
 */
fun <T : Any> forEachKeysetPage(
    entityManager: EntityManager,
    pageSize: Long,
    idPath: NumberPath<Long>,
    idOf: (T) -> Long,
    afterId: Long = 0L,
    idCap: Long? = null,
    baseQuery: (JPAQueryFactory) -> JPAQuery<T>,
    consume: (List<T>) -> Unit,
) {
    val queryFactory = JPAQueryFactory(entityManager)
    var lastId = afterId
    while (true) {
        entityManager.clear()
        val page =
            baseQuery(queryFactory)
                .where(idPath.gt(lastId), idCap?.let { idPath.loe(it) })
                .orderBy(idPath.asc())
                .limit(pageSize)
                .fetch()
        if (page.isEmpty()) return
        lastId = idOf(page.last())
        consume(page)
    }
}

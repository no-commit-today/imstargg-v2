package com.imstargg.infrastructure.db.core.brawlstars.collection.repository

import org.hibernate.resource.jdbc.spi.StatementInspector
import java.util.concurrent.CopyOnWriteArrayList

/** 테스트가 나간 SQL 문장을 읽도록 모아 둔다. Hibernate 가 기본 생성자로 만든다. */
class SelectCapturingStatementInspector : StatementInspector {
    override fun inspect(sql: String): String {
        statements.add(sql)
        return sql
    }

    companion object {
        val statements: MutableList<String> = CopyOnWriteArrayList()
    }
}

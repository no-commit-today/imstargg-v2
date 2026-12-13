package com.imstargg.batch.statistics.measure

import org.hibernate.resource.jdbc.spi.StatementInspector
import java.util.Collections

/**
 * Hibernate 가 실제로 낸 SQL 을 잡는다. 측정 테스트가 `hibernate.session_factory.statement_inspector` 로 클래스 이름을 넘기므로
 * Hibernate 가 인스턴스를 만든다. 잡은 SQL 은 클래스에 둔다. [capture] 안에서만 잡는다.
 */
class PlayerPercentileMeasureStatementInspector : StatementInspector {
    override fun inspect(sql: String): String {
        if (capturing) captured += sql
        return sql
    }

    companion object {
        @Volatile
        private var capturing = false
        private val captured: MutableList<String> = Collections.synchronizedList(mutableListOf())

        /** [block] 이 도는 동안 낸 SQL 을 차례로 돌려준다. */
        fun capture(block: () -> Unit): List<String> {
            captured.clear()
            capturing = true
            try {
                block()
            } finally {
                capturing = false
            }
            return captured.toList()
        }
    }
}

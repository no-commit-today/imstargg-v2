package com.imstargg.worker.brawlstars.application.collection

import com.imstargg.worker.brawlstars.implement.collection.CollectionFullBattleRetryingWriter
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.lang.reflect.AnnotatedElement

/**
 * 전체 수집의 재시도는 시도마다 [com.imstargg.worker.brawlstars.implement.collection.CollectionFullBattleWriter] 의 새
 * 트랜잭션이어야 한다. 서비스나 재시도기에 트랜잭션이 붙으면 첫 시도의 실패가 바깥 트랜잭션을 롤백 전용으로 만든다.
 * 재시도기의 경계는 실제 DB 로도 고정한다(`CollectionFullBattleRetryingWriterTransactionTest`). 서비스는 여기서만 본다.
 */
class CollectionFullBattleTransactionBoundaryTest {
    @Test
    fun `서비스와 재시도기의 클래스와 메서드에 트랜잭션이 없다`() {
        // given
        val classes = listOf(CollectionFullBattleAccumulationService::class.java, CollectionFullBattleRetryingWriter::class.java)

        // when
        val annotated =
            classes.flatMap { type ->
                (listOf<AnnotatedElement>(type) + type.declaredMethods)
                    .filter { element -> element.annotations.any { it.annotationClass.qualifiedName in TRANSACTIONAL } }
                    .map { "${type.simpleName}: $it" }
            }

        // then
        assertThat(annotated).isEmpty()
    }

    private companion object {
        val TRANSACTIONAL =
            setOf(
                "org.springframework.transaction.annotation.Transactional",
                "jakarta.transaction.Transactional",
            )
    }
}

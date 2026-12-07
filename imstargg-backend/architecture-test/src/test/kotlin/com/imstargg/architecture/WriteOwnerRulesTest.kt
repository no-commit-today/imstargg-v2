package com.imstargg.architecture

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class WriteOwnerRulesTest {
    @Test
    fun `다른 도메인에 쓰는 호출은 정확히 일곱이다`() {
        val source = "com/imstargg/archexample/api/operation/implement/ExOperationDataWriter.kt"
        val infra = "com.imstargg.archexample.infrastructure"

        assertThat(violations).containsExactlyInAnyOrder(
            Violation("WRITE_REPOSITORY", source, "$infra.db.core.brawlstars.ExBrawlerJpaRepository#save"),
            Violation("WRITE_REPOSITORY", source, "$infra.db.core.brawlstars.ExBrawlerJpaRepository#deleteById"),
            Violation("WRITE_CACHE", source, "$infra.redis.core.brawlstars.ExBrawlerCacheRepository#evict"),
            Violation("WRITE_ENTITY", source, "$infra.db.core.brawlstars.ExBrawlerEntity#updateName"),
            Violation("WRITE_ENTITY", source, "$infra.db.core.brawlstars.ExBrawlerEntity#setName"),
            Violation("WRITE_ENTITY", source, "$infra.db.core.brawlstars.ExBrawlerEntity#toRetired"),
            Violation("WRITE_CACHE", source, "$infra.redis.core.brawlstars.ExBrawlerCacheStore#evict"),
        )
    }

    @Test
    fun `읽기와 자기 도메인의 쓰기는 위반이 아니다`() {
        assertThat(violations).describedAs("위반이 비어 있다").isNotEmpty()

        val sourceFileNames = violations.map { it.source.substringAfterLast('/') }

        assertThat(sourceFileNames).doesNotContain("ExOperationDataReader.kt", "ExBrawlerStore.kt")
    }

    private val violations by lazy { writeOwnerViolations(EXAMPLE_BASE_PACKAGE) }
}

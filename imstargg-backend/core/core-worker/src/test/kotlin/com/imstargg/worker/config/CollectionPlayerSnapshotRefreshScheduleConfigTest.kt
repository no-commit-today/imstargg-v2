package com.imstargg.worker.config

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.boot.env.YamlPropertySourceLoader
import org.springframework.core.env.EnumerablePropertySource
import org.springframework.core.io.FileSystemResource

/**
 * 테스트 리소스의 `application.yml` 이 클래스패스에서 main 의 것을 가리므로 main 의 파일을 직접 읽는다.
 */
class CollectionPlayerSnapshotRefreshScheduleConfigTest {
    @Test
    fun `스냅샷 수집은 prod 구역에만 켜져 있다`() {
        // given
        val documents =
            YamlPropertySourceLoader()
                .load("application.yml", FileSystemResource(MAIN_APPLICATION_YML))
                .map { it as EnumerablePropertySource<*> }

        // when
        val prod = documents.single { it.getProperty("spring.config.activate.on-profile") == "prod" }
        val others = documents.filter { it !== prod }

        // then
        assertThat(prod.getProperty("$PREFIX.enabled")?.toString()).isEqualTo("true")
        assertThat(prod.getProperty("$PREFIX.interval")?.toString()).isEqualTo("2s")
        assertThat(prod.getProperty("$PREFIX.player-count")?.toString()).isEqualTo("5")
        assertThat(prod.getProperty("$PREFIX.candidate-multiplier")?.toString()).isEqualTo("10")
        assertThat(prod.getProperty("$PREFIX.concurrency")?.toString()).isEqualTo("2")
        assertThat(prod.getProperty("$PREFIX.summary-interval")?.toString()).isEqualTo("5m")
        assertThat(others).isNotEmpty()
        assertThat(others.flatMap { it.propertyNames.toList() }).noneMatch { it.startsWith(PREFIX) }
    }

    companion object {
        private const val PREFIX = "app.schedule.collection-player-snapshot-refresh"
        private const val MAIN_APPLICATION_YML = "src/main/resources/application.yml"
    }
}

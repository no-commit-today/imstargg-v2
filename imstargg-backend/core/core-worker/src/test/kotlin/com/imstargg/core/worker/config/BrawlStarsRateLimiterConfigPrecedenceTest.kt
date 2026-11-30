package com.imstargg.core.worker.config

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.junit.jupiter.api.io.TempDir
import org.springframework.boot.WebApplicationType
import org.springframework.boot.builder.SpringApplicationBuilder
import java.io.File
import java.nio.file.Files
import java.nio.file.Path

/**
 * 운영 jar 와 같은 설정 파일 구성에서 core-worker 의 브롤스타즈 제한기 한도가 `brawlstars-client.yml` 의 prod 값을 이기는지 확인한다.
 *
 * `brawlstars-client.yml` 은 core-batch 도 import 하므로 worker 만 다른 한도를 쓰려면 worker 의 `application.yml` 에서 덮는다.
 * import 한 파일과 프로필 전용 파일은 덮는 쪽보다 우선할 수 있어 실제 구성으로 띄워 본다. 테스트 리소스의 `application.yml` 이
 * main 의 것을 가리므로, main 의 파일과 의존 모듈의 설정 파일을 한 폴더에 모아 `spring.config.location` 으로 띄운다.
 */
class BrawlStarsRateLimiterConfigPrecedenceTest {
    @TempDir
    private lateinit var configDir: Path

    @Test
    fun `prod 에서 worker 의 제한기 한도가 brawlstars-client 의 prod 값을 이긴다`() {
        // given
        prepareProductionLikeConfigDir()

        // when
        val environment =
            SpringApplicationBuilder(EmptyConfig::class.java)
                .web(WebApplicationType.NONE)
                .run("--spring.config.location=file:$configDir/", "--spring.profiles.active=prod")
                .use { it.environment }

        // then
        assertThat(environment.getProperty("$RATE_LIMITER_PREFIX.limit-for-period")).isEqualTo("30")
        assertThat(environment.getProperty("$RATE_LIMITER_PREFIX.limit-refresh-period")).isEqualTo("1s")
        assertThat(environment.getProperty("$RATE_LIMITER_PREFIX.timeout-duration")).isEqualTo("600s")
    }

    private fun prepareProductionLikeConfigDir() {
        File(MAIN_RESOURCES_DIR).listFiles { file -> file.extension == "yml" }!!.forEach {
            Files.copy(it.toPath(), configDir.resolve(it.name))
        }
        DEPENDENCY_CONFIG_FILES.forEach { name ->
            val resources = javaClass.classLoader.getResources(name).toList()
            assertThat(resources).describedAs("클래스패스의 $name").hasSize(1)
            resources.single().openStream().use { Files.copy(it, configDir.resolve(name)) }
        }
    }

    /** 설정만 읽으면 되므로 빈이 없다. 컴포넌트 스캔에 잡히지 않도록 `@Configuration` 을 달지 않는다. */
    class EmptyConfig

    companion object {
        private const val RATE_LIMITER_PREFIX = "resilience4j.ratelimiter.instances.brawlstars"
        private const val MAIN_RESOURCES_DIR = "src/main/resources"
        private val DEPENDENCY_CONFIG_FILES =
            listOf(
                "application-db.yml",
                "application-db-lock.yml",
                "application-aws-sqs.yml",
                "application-redis.yml",
                "logging.yml",
                "http-client.yml",
                "monitoring.yml",
                "brawlstars-client.yml",
            )
    }
}

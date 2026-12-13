package com.imstargg.worker.config

import com.imstargg.worker.brawlstars.application.collection.CollectionFullBattleAccumulationService
import com.imstargg.worker.brawlstars.schedule.collection.CollectionFullBattleAccumulationScheduler
import io.mockk.mockk
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.boot.context.properties.source.ConfigurationPropertySources
import org.springframework.boot.env.YamlPropertySourceLoader
import org.springframework.boot.test.context.runner.ApplicationContextRunner
import org.springframework.core.env.EnumerablePropertySource
import org.springframework.core.env.StandardEnvironment
import org.springframework.core.env.SystemEnvironmentPropertySource
import org.springframework.core.io.FileSystemResource
import java.util.function.Supplier

/**
 * 전체 수집은 어느 프로필에서도 켜지 않는다 — 운영은 배포 값의 환경 변수로 켠다.
 *
 * 테스트 리소스의 `application.yml` 이 클래스패스에서 main 의 것을 가리므로 main 의 파일을 직접 읽는다.
 * 조건부 빈은 스케줄러와 그 의존(mockk)만 올린 컨텍스트로 본다.
 */
class CollectionFullBattleScheduleConfigTest {
    private val runner =
        ApplicationContextRunner()
            .withBean(
                CollectionFullBattleAccumulationService::class.java,
                Supplier { mockk<CollectionFullBattleAccumulationService>(relaxUnitFun = true) },
            ).withUserConfiguration(CollectionFullBattleAccumulationScheduler::class.java)

    @Test
    fun `기본 문서에서 꺼져 있다`() {
        // given
        val documents = loadDocuments()

        // when
        val default = documents.single { it.getProperty("spring.config.activate.on-profile") == null }

        // then
        assertThat(default.getProperty("$PREFIX.enabled")?.toString()).isEqualTo("false")
        assertThat(default.getProperty("$PREFIX.interval")?.toString()).isEqualTo("12s")
        assertThat(default.getProperty("$PREFIX.player-count")?.toString()).isEqualTo("1")
        assertThat(default.getProperty("$PREFIX.summary-interval")?.toString()).isEqualTo("5m")
    }

    @Test
    fun `다른 프로필 문서는 이 설정을 적지 않는다`() {
        // given
        val documents = loadDocuments()

        // when
        val profiled = documents.filter { it.getProperty("spring.config.activate.on-profile") != null }

        // then
        assertThat(profiled.map { it.getProperty("spring.config.activate.on-profile").toString() })
            .containsExactlyInAnyOrder("local", "local-dev", "prod")
        assertThat(profiled.flatMap { it.propertyNames.toList() }).noneMatch { it.startsWith(PREFIX) }
    }

    @Test
    fun `enabled 가 없으면 스케줄러 빈이 없다`() {
        runner.run { context ->
            assertThat(context).doesNotHaveBean(CollectionFullBattleAccumulationScheduler::class.java)
        }
    }

    @Test
    fun `enabled 가 참이면 스케줄러 빈이 있다`() {
        runner.withPropertyValues("$PREFIX.enabled=true").run { context ->
            assertThat(context).hasSingleBean(CollectionFullBattleAccumulationScheduler::class.java)
        }
    }

    @Test
    fun `환경 변수 이름으로 켜도 스케줄러 빈이 있다`() {
        runner
            .withInitializer { context ->
                val environment = context.environment
                environment.propertySources.addFirst(
                    SystemEnvironmentPropertySource(
                        StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME,
                        mapOf<String, Any>("APP_SCHEDULE_COLLECTIONFULLBATTLE_ENABLED" to "true"),
                    ),
                )
                // 하이픈을 뺀 환경 변수 이름은 이 연결이 푼다. 운영의 SpringApplication 처럼 붙이고, 러너가 붙이는지에 기대지 않는다
                ConfigurationPropertySources.attach(environment)
            }.run { context ->
                assertThat(context).hasSingleBean(CollectionFullBattleAccumulationScheduler::class.java)
            }
    }

    private fun loadDocuments(): List<EnumerablePropertySource<*>> =
        YamlPropertySourceLoader()
            .load("application.yml", FileSystemResource(MAIN_APPLICATION_YML))
            .map { it as EnumerablePropertySource<*> }

    companion object {
        private const val PREFIX = "app.schedule.collection-full-battle"
        private const val MAIN_APPLICATION_YML = "src/main/resources/application.yml"
    }
}

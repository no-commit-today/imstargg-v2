package com.imstargg.worker.config

import com.imstargg.worker.brawlstars.application.collection.CollectionFullBattleAccumulationService
import com.imstargg.worker.brawlstars.schedule.collection.CollectionFullBattleAccumulationScheduler
import io.mockk.mockk
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.boot.context.properties.source.ConfigurationPropertySources
import org.springframework.boot.env.YamlPropertySourceLoader
import org.springframework.boot.test.context.runner.ApplicationContextRunner
import org.springframework.core.env.ConfigurableEnvironment
import org.springframework.core.env.EnumerablePropertySource
import org.springframework.core.env.StandardEnvironment
import org.springframework.core.env.SystemEnvironmentPropertySource
import org.springframework.core.io.FileSystemResource
import java.util.function.Supplier

/**
 * 전체 수집은 운영(prod)에서만 켠다. 끌 때는 배포 값의 환경 변수로 끈다.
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
    fun `운영 프로필만 켜고 나머지 값은 기본 문서를 따른다`() {
        // given
        val documents = loadDocuments()

        // when
        val propertiesByProfile =
            documents
                .filter { it.getProperty("spring.config.activate.on-profile") != null }
                .associate { document ->
                    document.getProperty("spring.config.activate.on-profile").toString() to
                        document.propertyNames
                            .filter { it.startsWith(PREFIX) }
                            .associateWith { document.getProperty(it).toString() }
                }

        // then
        assertThat(propertiesByProfile).isEqualTo(
            mapOf(
                "local" to emptyMap(),
                "local-dev" to emptyMap(),
                "prod" to mapOf("$PREFIX.enabled" to "true"),
            ),
        )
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
    fun `운영 프로필 값이면 스케줄러 빈이 있다`() {
        runner.withInitializer { it.environment.addProdDocument() }.run { context ->
            assertThat(context).hasSingleBean(CollectionFullBattleAccumulationScheduler::class.java)
        }
    }

    @Test
    fun `운영에서 환경 변수로 끄면 스케줄러 빈이 없다`() {
        runner
            .withInitializer { context ->
                val environment = context.environment
                environment.addProdDocument()
                environment.propertySources.addFirst(
                    SystemEnvironmentPropertySource(
                        StandardEnvironment.SYSTEM_ENVIRONMENT_PROPERTY_SOURCE_NAME,
                        mapOf<String, Any>("APP_SCHEDULE_COLLECTIONFULLBATTLE_ENABLED" to "false"),
                    ),
                )
                // 하이픈을 뺀 환경 변수 이름은 이 연결이 푼다. 운영의 SpringApplication 처럼 붙이고, 러너가 붙이는지에 기대지 않는다
                ConfigurationPropertySources.attach(environment)
            }.run { context ->
                assertThat(context).doesNotHaveBean(CollectionFullBattleAccumulationScheduler::class.java)
            }
    }

    private fun ConfigurableEnvironment.addProdDocument() {
        propertySources.addLast(
            loadDocuments().single { it.getProperty("spring.config.activate.on-profile") == "prod" },
        )
        // 운영 문서는 주기를 적지 않는다. 기본 문서에서 온다
        propertySources.addLast(
            loadDocuments().single { it.getProperty("spring.config.activate.on-profile") == null },
        )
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

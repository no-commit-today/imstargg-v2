package com.imstargg.api.statistics.implement

import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import org.springframework.cache.annotation.Cacheable
import kotlin.reflect.full.declaredFunctions
import kotlin.reflect.full.findAnnotation
import kotlin.reflect.full.valueParameters

/**
 * 통계 `*WithCache` 의 `@Cacheable` 키 규칙을 지킨다.
 * - 메서드에 파라미터를 더하거나 빼면 key 표현식도 함께 바꾼다(빠지면 첫 테스트가 실패한다).
 * - 키 형식이나 캐시에 담는 타입의 모양이 바뀌면 그 메서드의 `v{N}:` 를 올린다(스냅샷 테스트가 형식 변경을 알린다).
 */
class StatisticsCacheKeyTest {
    private val targets =
        listOf(
            BattleResultStatsRepositoryWithCache::class,
            BattleRankStatsRepositoryWithCache::class,
            StatsPatchRepositoryWithCache::class,
        )

    @Test
    fun `Cacheable key 표현식은 메서드의 모든 파라미터를 포함한다`() {
        targets.forEach { klass ->
            klass.declaredFunctions.forEach { fn ->
                val cacheable = fn.findAnnotation<Cacheable>() ?: return@forEach
                fn.valueParameters.forEach { param ->
                    assertThat(cacheable.key)
                        .withFailMessage(
                            "%s.%s 의 캐시 키에 #%s 가 없습니다 — 파라미터를 추가했다면 key 도 갱신하세요",
                            klass.simpleName,
                            fn.name,
                            param.name,
                        ).contains("#${param.name}")
                }
            }
        }
    }

    @Test
    fun `캐시 키 스냅샷 - 형식이 바뀌면 메서드 단위 v prefix 범프를 검토할 것`() {
        // given
        val keys =
            targets
                .flatMap { klass ->
                    klass.declaredFunctions.mapNotNull { fn ->
                        fn.findAnnotation<Cacheable>()?.let { "${klass.simpleName}.${fn.name}" to it.key }
                    }
                }.toMap()

        // then
        assertThat(keys).isEqualTo(
            mapOf(
                "BattleResultStatsRepositoryWithCache.findBrawlerResultStats" to
                    "'v9:brawlerResultStats:' + #eventId + ':' + #tierRange + ':' + #patchId",
                "BattleResultStatsRepositoryWithCache.findBrawlerEventResultStats" to
                    "'v1:brawlerEventResultStats:' + #brawlerId + ':' + #tierRange + ':' + #patchId",
                "BattleResultStatsRepositoryWithCache.findBrawlerPairResultStats" to
                    "'v6:brawlerPairResultStats:' + #brawlerId + ':' + #tierRange + ':' + #patchId",
                "BattleResultStatsRepositoryWithCache.findBrawlerEnemyResultStats" to
                    "'v6:brawlerEnemyResultStats:' + #brawlerId + ':' + #tierRange + ':' + #patchId",
                "BattleResultStatsRepositoryWithCache.findBrawlerTrioResultStats" to
                    "'v4:brawlerTrioResultStats:' + #brawlerId + ':' + #tierRange + ':' + #patchId",
                "BattleRankStatsRepositoryWithCache.findBrawlerRankStats" to
                    "'v5:brawlerRankStats:' + #eventId + ':' + #tierRange + ':' + #patchId",
                "StatsPatchRepositoryWithCache.findStatsPatches" to "'v3:statsPatches'",
            ),
        )
    }
}

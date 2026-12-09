package com.imstargg.worker.config

import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import kotlin.random.Random

@Configuration
class RandomConfig {
    /** 무작위 추출을 테스트에서 고정할 수 있게 주입받는다. [Random.Default] 는 여러 스레드가 함께 써도 된다. */
    @Bean
    fun random(): Random = Random.Default
}

package com.imstargg.worker.config

import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

@Configuration
class CollectionFullBattleAccumulationExecutorConfig {
    /**
     * 전체 수집의 틱이 일을 넘기는 곳. 스케줄 스레드는 전투 수집과 함께 쓰므로 DB · API 를 여기서 부른다.
     *
     * 끌 때는 `shutdown` 을 부른다. 추론에 맡기면 이 실행기가 가진 `close` 가 골라져 도는 일(레이트리밋 대기 포함)이
     * 끝날 때까지 종료를 막는다.
     */
    @Bean(destroyMethod = "shutdown")
    fun collectionFullBattleAccumulationExecutor(): ExecutorService = Executors.newVirtualThreadPerTaskExecutor()
}

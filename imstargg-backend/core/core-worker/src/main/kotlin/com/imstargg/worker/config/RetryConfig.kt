package com.imstargg.worker.config

import org.springframework.context.annotation.Configuration
import org.springframework.resilience.annotation.EnableResilientMethods

/**
 * 재시도 어드바이스(`@Retryable`)는 항상 트랜잭션 어드바이스 바깥에 적용되어, 둘을 함께 단 메서드는 재시도마다 새 트랜잭션을 연다.
 */
@Configuration
@EnableResilientMethods
class RetryConfig

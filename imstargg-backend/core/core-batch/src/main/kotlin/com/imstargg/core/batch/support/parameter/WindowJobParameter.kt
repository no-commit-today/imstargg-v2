package com.imstargg.core.batch.support.parameter

import io.github.oshai.kotlinlogging.KotlinLogging
import jakarta.annotation.PostConstruct
import org.springframework.beans.factory.annotation.Value

private val log = KotlinLogging.logger {}

/** 실행 인자 `window`: 실행 시각의 UTC epoch 초를 3600 으로 나눈 몫(그 시각). */
open class WindowJobParameter {
    @set:Value("#{jobParameters['$KEY']}")
    open var window: Long? = null

    @PostConstruct
    open fun init() {
        log.debug { "JobParameter[$KEY]=$window" }
    }

    companion object {
        const val KEY = "window"
    }
}

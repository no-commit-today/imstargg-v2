package com.imstargg.core.batch.support.parameter

import io.github.oshai.kotlinlogging.KotlinLogging
import jakarta.annotation.PostConstruct
import org.springframework.beans.factory.annotation.Value

private val log = KotlinLogging.logger {}

/** 실행 인자 `window`: 실행 시각의 UTC epoch 초를 잡이 정한 길이로 나눈 몫. 매시 알림은 3600(그 시각), 새 게임 버전 알림은 86400(그날). */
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

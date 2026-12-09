package com.imstargg.batch.support.alert

import org.springframework.boot.context.properties.ConfigurationProperties

/**
 * `app.alert.type` 을 기동 때 검사한다 — 값이 없거나 [AlertManagerType] 에 없는 값이면 기동이 실패한다([AlertConfig] 만으로는 없을 때 NO_OPS 로 넘어간다).
 */
@ConfigurationProperties(prefix = "app.alert")
data class AlertProperties(
    val type: AlertManagerType,
)

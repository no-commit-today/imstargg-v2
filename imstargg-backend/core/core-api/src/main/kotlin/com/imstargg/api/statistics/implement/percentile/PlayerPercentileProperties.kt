package com.imstargg.api.statistics.implement.percentile

import org.springframework.boot.context.properties.ConfigurationProperties
import java.time.Duration

@ConfigurationProperties("app.statistics.player-percentile")
data class PlayerPercentileProperties(
    /** 가장 새 세대의 번호 확인을 다시 넘기기까지 두는 시간. 0 이면 요청마다 확인을 넘긴다. */
    val latestGenerationReadInterval: Duration = Duration.ofSeconds(60),
) {
    init {
        require(!latestGenerationReadInterval.isNegative) {
            "latestGenerationReadInterval 은 음수일 수 없다: $latestGenerationReadInterval"
        }
    }
}

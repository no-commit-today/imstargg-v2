package com.imstargg.core.batch.domain.operation

import com.imstargg.core.batch.job.operation.GameVersionAlertJobConfig
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test
import java.time.Instant

class GameVersionAlertMessageTest {
    @Test
    fun `게임 버전 하나의 알림`() {
        // when
        val alert =
            GameVersionAlertMessage.of(
                repository = REPOSITORY,
                commitSha = COMMIT_SHA,
                committedAt = Instant.parse("2026-11-04T18:22:32Z"),
                gameVersions = listOf("70.648"),
            )

        // then
        assertThat(alert.title).isEqualTo("[gameVersionAlertJob] 새 게임 버전")
        assertThat(alert.title).startsWith("[${GameVersionAlertJobConfig.JOB_NAME}]")
        assertThat(alert.content).isEqualTo(
            """
            게임 버전 70.648
            커밋 437af4bf141583719a77f4fc83d8763154191484
            커밋 시각 2026-11-05 03:22 KST
            https://github.com/tailsjs/brawl-stars-assets/tree/437af4bf141583719a77f4fc83d8763154191484/70.648
            """.trimIndent(),
        )
        assertThat(alert.ex).isNull()
    }

    @Test
    fun `게임 버전이 여럿이면 버전 줄을 먼저, 주소 줄을 끝에 적는다`() {
        // when
        val alert =
            GameVersionAlertMessage.of(
                repository = REPOSITORY,
                commitSha = COMMIT_SHA,
                committedAt = Instant.parse("2026-11-04T18:22:32Z"),
                gameVersions = listOf("71.1", "71.2"),
            )

        // then
        assertThat(alert.content).isEqualTo(
            """
            게임 버전 71.1
            게임 버전 71.2
            커밋 437af4bf141583719a77f4fc83d8763154191484
            커밋 시각 2026-11-05 03:22 KST
            https://github.com/tailsjs/brawl-stars-assets/tree/437af4bf141583719a77f4fc83d8763154191484/71.1
            https://github.com/tailsjs/brawl-stars-assets/tree/437af4bf141583719a77f4fc83d8763154191484/71.2
            """.trimIndent(),
        )
    }

    companion object {
        private const val REPOSITORY = "tailsjs/brawl-stars-assets"
        private const val COMMIT_SHA = "437af4bf141583719a77f4fc83d8763154191484"
    }
}

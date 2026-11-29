package com.imstargg.core.batch.domain.operation

import com.imstargg.core.batch.support.alert.AlertCommand
import com.imstargg.infrastructure.db.core.KOREA_ZONE
import java.time.Instant
import java.time.format.DateTimeFormatter

/**
 * 새 게임 버전 알림이 Discord 로 보내는 문구. 커밋 하나에 한 건이다.
 *
 * 게임 버전 줄을 모두 먼저, 이어서 커밋과 커밋 시각(`yyyy-MM-dd HH:mm KST`), 끝에 버전 폴더의 주소를 버전마다 적는다.
 * 스킬의 명령은 싣지 않는다. 명령이 바뀔 때 이 문구가 함께 바뀌어야 하기 때문이다.
 */
object GameVersionAlertMessage {
    // domain 은 job 을 가져다 쓰지 않는다. 잡 이름(GameVersionAlertJobConfig.JOB_NAME)과 같은지는 GameVersionAlertMessageTest 가 본다.
    private const val JOB_NAME = "gameVersionAlertJob"
    private val DATE_TIME_FORMAT = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm 'KST'").withZone(KOREA_ZONE)

    fun of(
        repository: String,
        commitSha: String,
        committedAt: Instant,
        gameVersions: List<String>,
    ): AlertCommand =
        AlertCommand(
            title = "[$JOB_NAME] 새 게임 버전",
            content =
                (
                    gameVersions.map { "게임 버전 $it" } +
                        listOf("커밋 $commitSha", "커밋 시각 ${DATE_TIME_FORMAT.format(committedAt)}") +
                        gameVersions.map { "https://github.com/$repository/tree/$commitSha/$it" }
                ).joinToString("\n"),
            ex = null,
        )
}

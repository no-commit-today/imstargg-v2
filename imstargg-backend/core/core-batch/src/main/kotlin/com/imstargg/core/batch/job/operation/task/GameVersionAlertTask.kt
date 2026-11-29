package com.imstargg.core.batch.job.operation.task

import com.imstargg.core.batch.domain.operation.GameVersionAlertMessage
import com.imstargg.core.batch.domain.operation.GameVersionAlertWindow
import com.imstargg.core.batch.domain.operation.GameVersionDetector
import com.imstargg.core.batch.job.operation.GameVersionAlertJobConfig
import com.imstargg.core.batch.support.alert.AlertManager
import com.imstargg.core.batch.support.github.GitHubClient
import com.imstargg.core.batch.support.github.GitHubCommit
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component

private val log = KotlinLogging.logger {}

/**
 * 게임 데이터 공개 리포에 새 게임 버전 폴더가 올라오면 알린다.
 *
 * - 실행 인자 `window` 의 구간([GameVersionAlertWindow])에 committer 시각이 든 `master` 커밋을 본다. GitHub 의
 *   `until` 이 끝을 포함할 수 있어, 받은 커밋을 구간으로 다시 거른다. 그래서 구간 끝 시각의 커밋은 다음 구간에서 한 번만 본다.
 * - 커밋마다 최상위 폴더를 첫째 부모의 것과 견줘 새로 생긴 게임 버전 폴더를 찾고([GameVersionDetector]), 있으면 커밋 하나에
 *   한 건을 알린다. 부모가 없는 커밋은 견주지 않는다. 이력을 다시 쓴 리포의 첫 커밋을 지난 버전 수백 개로 알리지 않기 위해서다.
 * - 알림을 보냈는지는 남기지 않는다. 다음은 놓친다. 그날 잡이 아예 돌지 않은 경우, 커밋 시각은 구간 끝 바로 앞인데 리포에
 *   올라온 것은 구간 끝 뒤인 경우(다음 구간은 커밋 시각으로 거르므로 그 커밋을 보지 않는다). 큰 업데이트에는 릴리스 노트 알림도
 *   오므로 받아들였다.
 * - GitHub 을 읽지 못하면 예외를 잡지 않는다. 잡이 실패하고 `JobFailureAlertListener` 가 알린다.
 */
@Component
class GameVersionAlertTask(
    private val gitHubClient: GitHubClient,
    private val alertManager: AlertManager,
) {
    fun alert(window: Long) {
        val range = GameVersionAlertWindow.of(window)
        log.info { "[$JOB_NAME] 새 게임 버전 감지 시작 window=$window, ${range.start} ~ ${range.end}" }
        val commits =
            gitHubClient
                .getCommits(repository = REPOSITORY, branch = BRANCH, since = range.start, until = range.end)
                .filter { it.committedAt >= range.start && it.committedAt < range.end }
                .sortedBy { it.committedAt }

        var alertCount = 0
        for (commit in commits) {
            val gameVersions = detect(commit) ?: continue
            if (gameVersions.isEmpty()) continue
            log.info { "[$JOB_NAME] 새 게임 버전 ${gameVersions.joinToString()} - 커밋 ${commit.sha}" }
            alertManager.alert(
                GameVersionAlertMessage.of(
                    repository = REPOSITORY,
                    commitSha = commit.sha,
                    committedAt = commit.committedAt,
                    gameVersions = gameVersions,
                ),
            )
            alertCount++
        }
        log.info { "[$JOB_NAME] 새 게임 버전 감지 완료 window=$window, 커밋=${commits.size}건, 알림=${alertCount}건" }
    }

    /** 커밋이 더한 게임 버전 폴더. 부모가 없어 견주지 못하면 null. */
    private fun detect(commit: GitHubCommit): List<String>? {
        val parentSha = commit.parentShas.firstOrNull()
        if (parentSha == null) {
            log.warn { "[$JOB_NAME] 부모가 없는 커밋이라 견주지 않는다 - ${commit.sha}" }
            return null
        }
        return GameVersionDetector.detect(
            folderNames = gitHubClient.getFolderNames(REPOSITORY, commit.sha),
            parentFolderNames = gitHubClient.getFolderNames(REPOSITORY, parentSha),
        )
    }

    companion object {
        private const val JOB_NAME = GameVersionAlertJobConfig.JOB_NAME
        private const val REPOSITORY = "tailsjs/brawl-stars-assets"
        private const val BRANCH = "master"
    }
}

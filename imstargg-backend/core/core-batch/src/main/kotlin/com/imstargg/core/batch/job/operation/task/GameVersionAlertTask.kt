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
 * - 모든 커밋을 먼저 판정하고 알림은 그 뒤에 보낸다. GitHub 을 읽다 실패한 실행은 알림을 하나도 보내지 않으므로,
 *   같은 `window` 로 다시 돌려도 알림이 겹치지 않는다. 같은 커밋의 폴더 목록은 한 실행에서 한 번만 읽는다.
 * - 구간의 커밋이 [MAX_COMMITS] 개를 넘으면 폴더를 읽기 전에 실패한다. 비인증 한도 안에서 다 견줄 수 없는데,
 *   일부만 알리고 한도에 걸려 실패하면 다시 돌릴 때마다 앞의 알림이 또 나가기 때문이다. 리포를 몰아서 채운 날(2024-07-01 에
 *   26커밋)이 이런 경우다.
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

        check(commits.size <= MAX_COMMITS) {
            "구간에 커밋이 ${commits.size}개라 GitHub 비인증 한도(시간에 60번) 안에서 다 견줄 수 없다 - 한도 ${MAX_COMMITS}개, window=$window"
        }

        val folderNamesBySha = mutableMapOf<String, Set<String>>()
        val folderNames = { sha: String -> folderNamesBySha.getOrPut(sha) { gitHubClient.getFolderNames(REPOSITORY, sha) } }
        val detected =
            commits.mapNotNull { commit ->
                detect(commit, folderNames)
                    ?.takeIf { it.isNotEmpty() }
                    ?.let { commit to it }
            }

        detected.forEach { (commit, gameVersions) ->
            log.info { "[$JOB_NAME] 새 게임 버전 ${gameVersions.joinToString()} - 커밋 ${commit.sha}" }
            alertManager.alert(
                GameVersionAlertMessage.of(
                    repository = REPOSITORY,
                    commitSha = commit.sha,
                    committedAt = commit.committedAt,
                    gameVersions = gameVersions,
                ),
            )
        }
        log.info { "[$JOB_NAME] 새 게임 버전 감지 완료 window=$window, 커밋=${commits.size}건, 알림=${detected.size}건" }
    }

    /** 커밋이 더한 게임 버전 폴더. 부모가 없어 견주지 못하면 null. */
    private fun detect(
        commit: GitHubCommit,
        folderNames: (String) -> Set<String>,
    ): List<String>? {
        val parentSha = commit.parentShas.firstOrNull()
        if (parentSha == null) {
            log.warn { "[$JOB_NAME] 부모가 없는 커밋이라 견주지 않는다 - ${commit.sha}" }
            return null
        }
        return GameVersionDetector.detect(
            folderNames = folderNames(commit.sha),
            parentFolderNames = folderNames(parentSha),
        )
    }

    companion object {
        private const val JOB_NAME = GameVersionAlertJobConfig.JOB_NAME
        private const val REPOSITORY = "tailsjs/brawl-stars-assets"
        private const val BRANCH = "master"

        /** 커밋 목록 1번 + 커밋마다 폴더 목록 많아야 2번이 비인증 한도 60번 안에 들게 한다(1 + 2 × 25 = 51). */
        private const val MAX_COMMITS = 25
    }
}

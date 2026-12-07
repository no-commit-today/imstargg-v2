package com.imstargg.batch.operation.implement.github

import java.time.Instant

/**
 * GitHub 커밋 하나. [committedAt] 은 committer 시각이다(커밋 목록의 `since`·`until` 이 거르는 시각).
 * [parentShas] 는 응답의 순서 그대로이고 첫째가 첫째 부모다.
 */
data class GitHubCommit(
    val sha: String,
    val committedAt: Instant,
    val parentShas: List<String>,
)

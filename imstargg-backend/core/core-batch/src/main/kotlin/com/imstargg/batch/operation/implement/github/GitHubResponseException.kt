package com.imstargg.batch.operation.implement.github

/** GitHub API 의 응답이 기대한 모양과 달라 읽을 수 없을 때 던진다. */
class GitHubResponseException(
    message: String,
) : RuntimeException(message)

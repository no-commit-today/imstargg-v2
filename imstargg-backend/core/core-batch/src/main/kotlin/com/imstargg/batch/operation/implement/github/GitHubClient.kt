package com.imstargg.batch.operation.implement.github

import org.springframework.stereotype.Component
import org.springframework.web.client.RestClient
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.time.Instant
import java.time.format.DateTimeParseException

/**
 * 공개 리포의 커밋과 최상위 폴더를 GitHub API 로 읽는 클라이언트.
 *
 * - 인증 없이 부른다. 공개 리포라 토큰이 필요 없고, 속도 제한은 IP 당 시간에 60번이다.
 * - 커밋 목록은 쪽을 넘기지 않는다. 한 번에 100개를 받으므로 100개가 오면 일부만 본 것이라 예외다.
 * - 폴더 목록은 재귀 없이 최상위만 읽는다. 목록이 잘렸으면(`truncated`) 폴더를 다 못 본 것이라 예외다.
 * - 200 이 아닌 응답은 [RestClient] 가 던지는 예외를 그대로 둔다. 모양이 다른 응답은 [GitHubResponseException] 이다.
 *
 * `RestClient` 는 주입받은 빌더로 이 클래스 안에서 만든다. 빈으로 등록하면 core-api 호출용 `RestClient` 와 주입이 겹친다.
 */
@Component
class GitHubClient(
    restClientBuilder: RestClient.Builder,
) {
    private val restClient: RestClient = restClientBuilder.build()
    private val jsonMapper: JsonMapper = JsonMapper.builder().build()

    /** [branch] 에서 committer 시각이 [since] ~ [until] 인 커밋을 읽는다. GitHub 이 주는 순서(늦은 것부터) 그대로다. */
    fun getCommits(
        repository: String,
        branch: String,
        since: Instant,
        until: Instant,
    ): List<GitHubCommit> {
        val url = "$API_URL/repos/$repository/commits?sha=$branch&since=$since&until=$until&per_page=$COMMITS_PER_PAGE"
        val commits = read(url)
        if (!commits.isArray) {
            throw GitHubResponseException("커밋 목록이 배열이 아니다 - $url")
        }
        if (commits.size() >= COMMITS_PER_PAGE) {
            throw GitHubResponseException("한 구간에 커밋이 ${commits.size()}개 이상이라 쪽을 넘겨야 한다 - $url")
        }
        return commits
            .iterator()
            .asSequence()
            .map { toCommit(it, url) }
            .toList()
    }

    /** 커밋 [sha] 의 최상위 폴더 이름을 읽는다. */
    fun getFolderNames(
        repository: String,
        sha: String,
    ): Set<String> {
        val url = "$API_URL/repos/$repository/git/trees/$sha"
        val tree = read(url)
        if (tree.path("truncated").asBoolean(false)) {
            throw GitHubResponseException("최상위 폴더 목록이 잘렸다 - $url")
        }
        val entries = tree.path("tree")
        if (!entries.isArray) {
            throw GitHubResponseException("최상위 폴더 목록이 없다 - $url")
        }
        return entries
            .iterator()
            .asSequence()
            .filter { it.path("type").asString("") == TREE_TYPE }
            .map { it.path("path").asString("") }
            .filter { it.isNotEmpty() }
            .toSet()
    }

    private fun toCommit(
        commit: JsonNode,
        url: String,
    ): GitHubCommit {
        val sha = commit.path("sha").asString("")
        val committedAt =
            commit
                .path("commit")
                .path("committer")
                .path("date")
                .asString("")
        if (sha.isEmpty() || committedAt.isEmpty()) {
            throw GitHubResponseException("커밋에 sha 나 committer 시각이 없다 - $url, sha: $sha")
        }
        val parents = commit.path("parents")
        if (!parents.isArray) {
            throw GitHubResponseException("커밋에 부모 목록이 없다 - $url, sha: $sha")
        }
        return GitHubCommit(
            sha = sha,
            committedAt =
                try {
                    Instant.parse(committedAt)
                } catch (_: DateTimeParseException) {
                    throw GitHubResponseException("커밋의 committer 시각이 해석되지 않는다 - $url, sha: $sha, date: $committedAt")
                },
            parentShas =
                parents
                    .iterator()
                    .asSequence()
                    .map { it.path("sha").asString("") }
                    .toList(),
        )
    }

    private fun read(url: String): JsonNode {
        val body =
            restClient
                .get()
                .uri(url)
                .header("Accept", "application/vnd.github+json")
                .header("X-GitHub-Api-Version", API_VERSION)
                .header("User-Agent", USER_AGENT)
                .retrieve()
                .body(String::class.java)
                ?: throw GitHubResponseException("응답 본문이 없다 - $url")
        return try {
            jsonMapper.readTree(body)
        } catch (ex: Exception) {
            throw GitHubResponseException("응답을 JSON 으로 읽지 못했다 - $url, ${ex.message}")
        }
    }

    companion object {
        private const val API_URL = "https://api.github.com"
        private const val API_VERSION = "2022-11-28"
        private const val USER_AGENT = "core-batch"
        private const val COMMITS_PER_PAGE = 100
        private const val TREE_TYPE = "tree"
    }
}

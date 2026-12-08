package com.imstargg.batch.operation.implement.github

import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import org.springframework.http.HttpMethod
import org.springframework.http.HttpStatus
import org.springframework.http.MediaType
import org.springframework.test.web.client.MockRestServiceServer
import org.springframework.test.web.client.match.MockRestRequestMatchers.header
import org.springframework.test.web.client.match.MockRestRequestMatchers.method
import org.springframework.test.web.client.match.MockRestRequestMatchers.requestTo
import org.springframework.test.web.client.response.MockRestResponseCreators.withStatus
import org.springframework.test.web.client.response.MockRestResponseCreators.withSuccess
import org.springframework.web.client.HttpClientErrorException
import org.springframework.web.client.RestClient
import java.time.Instant

class GitHubClientTest {
    private val builder = RestClient.builder()
    private val server = MockRestServiceServer.bindTo(builder).build()
    private val sut = GitHubClient(builder)

    @Test
    fun `구간의 커밋을 읽는다`() {
        // given
        server
            .expect(requestTo(COMMITS_URL))
            .andExpect(method(HttpMethod.GET))
            .andExpect(header("Accept", "application/vnd.github+json"))
            .andExpect(header("X-GitHub-Api-Version", "2022-11-28"))
            .andExpect(header("User-Agent", "core-batch"))
            .andRespond(withSuccess("[${commitJson(COMMIT_SHA, "2026-11-04T18:22:32Z", PARENT_SHA)}]", MediaType.APPLICATION_JSON))

        // when
        val commits = getCommits()

        // then
        assertThat(commits).containsExactly(
            GitHubCommit(sha = COMMIT_SHA, committedAt = Instant.parse("2026-11-04T18:22:32Z"), parentShas = listOf(PARENT_SHA)),
        )
        server.verify()
    }

    @Test
    fun `병합 커밋은 부모를 순서대로 담는다`() {
        // given
        server
            .expect(requestTo(COMMITS_URL))
            .andRespond(withSuccess("[${commitJson(COMMIT_SHA, "2026-11-04T18:22:32Z", "p1", "p2")}]", MediaType.APPLICATION_JSON))

        // when
        val commits = getCommits()

        // then
        assertThat(commits.single().parentShas).containsExactly("p1", "p2")
    }

    @Test
    fun `커밋이 100개면 예외다`() {
        // given
        val commits = (1..100).joinToString(",") { commitJson("sha$it", "2026-11-04T18:22:32Z", PARENT_SHA) }
        server
            .expect(requestTo(COMMITS_URL))
            .andRespond(withSuccess("[$commits]", MediaType.APPLICATION_JSON))

        // when & then
        assertThatThrownBy { getCommits() }
            .isInstanceOf(GitHubResponseException::class.java)
    }

    @Test
    fun `커밋에 sha 나 committer 시각이 없으면 예외다`() {
        // given
        server
            .expect(requestTo(COMMITS_URL))
            .andRespond(
                withSuccess(
                    """[{"sha":"$COMMIT_SHA","commit":{"author":{"date":"2026-11-04T18:22:32Z"}},"parents":[]}]""",
                    MediaType.APPLICATION_JSON,
                ),
            )

        // when & then
        assertThatThrownBy { getCommits() }
            .isInstanceOf(GitHubResponseException::class.java)
    }

    @Test
    fun `최상위 폴더 이름을 읽는다`() {
        // given
        server
            .expect(requestTo(TREE_URL))
            .andExpect(method(HttpMethod.GET))
            .andExpect(header("User-Agent", "core-batch"))
            .andRespond(
                withSuccess(
                    """{"tree":[{"path":".github","type":"tree"},{"path":"70.648","type":"tree"},{"path":"README.md","type":"blob"}],"truncated":false}""",
                    MediaType.APPLICATION_JSON,
                ),
            )

        // when
        val names = sut.getFolderNames(REPOSITORY, COMMIT_SHA)

        // then
        assertThat(names).containsExactlyInAnyOrder(".github", "70.648")
        server.verify()
    }

    @Test
    fun `트리가 잘렸으면 예외다`() {
        // given
        server
            .expect(requestTo(TREE_URL))
            .andRespond(withSuccess("""{"tree":[{"path":"70.648","type":"tree"}],"truncated":true}""", MediaType.APPLICATION_JSON))

        // when & then
        assertThatThrownBy { sut.getFolderNames(REPOSITORY, COMMIT_SHA) }
            .isInstanceOf(GitHubResponseException::class.java)
    }

    @Test
    fun `200 이 아니면 RestClient 의 예외가 그대로 나온다`() {
        // given
        server
            .expect(requestTo(COMMITS_URL))
            .andRespond(withStatus(HttpStatus.FORBIDDEN))

        // when & then
        assertThatThrownBy { getCommits() }
            .isInstanceOf(HttpClientErrorException::class.java)
    }

    private fun getCommits(): List<GitHubCommit> =
        sut.getCommits(
            repository = REPOSITORY,
            branch = "master",
            since = Instant.parse("2026-11-04T00:40:00Z"),
            until = Instant.parse("2026-11-05T00:40:00Z"),
        )

    private fun commitJson(
        sha: String,
        committedAt: String,
        vararg parentShas: String,
    ): String =
        """{"sha":"$sha","commit":{"committer":{"date":"$committedAt"}},"parents":[${parentShas.joinToString(
            ",",
        ) { """{"sha":"$it"}""" }}]}"""

    companion object {
        private const val REPOSITORY = "tailsjs/brawl-stars-assets"
        private const val COMMIT_SHA = "437af4bf141583719a77f4fc83d8763154191484"
        private const val PARENT_SHA = "cc307ff0000000000000000000000000000000000"
        private const val COMMITS_URL =
            "https://api.github.com/repos/tailsjs/brawl-stars-assets/commits" +
                "?sha=master&since=2026-11-04T00:40:00Z&until=2026-11-05T00:40:00Z&per_page=100"
        private const val TREE_URL =
            "https://api.github.com/repos/tailsjs/brawl-stars-assets/git/trees/437af4bf141583719a77f4fc83d8763154191484"
    }
}

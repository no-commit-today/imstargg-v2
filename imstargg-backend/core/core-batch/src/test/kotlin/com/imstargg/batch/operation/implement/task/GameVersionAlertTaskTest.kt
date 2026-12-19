package com.imstargg.batch.operation.implement.task

import com.imstargg.batch.operation.implement.GameVersionAlertMessage
import com.imstargg.batch.operation.implement.github.GitHubClient
import com.imstargg.batch.operation.implement.github.GitHubCommit
import com.imstargg.batch.operation.implement.github.GitHubResponseException
import com.imstargg.batch.support.alert.AlertCommand
import com.imstargg.batch.support.alert.AlertManager
import io.mockk.every
import io.mockk.mockk
import io.mockk.verify
import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test
import java.time.Instant

class GameVersionAlertTaskTest {
    private val gitHubClient = mockk<GitHubClient>()
    private val alertManager = mockk<AlertManager>(relaxUnitFun = true)
    private val sut = GameVersionAlertTask(gitHubClient, alertManager)

    @Test
    fun `구간의 커밋이 더한 새 게임 버전을 알린다`() {
        // given
        givenCommits(GitHubCommit(sha = COMMIT_SHA, committedAt = COMMITTED_AT, parentShas = listOf(PARENT_SHA)))
        givenFolders(COMMIT_SHA, ".github", "CN-55.100", "69.230", "70.648")
        givenFolders(PARENT_SHA, ".github", "CN-55.100", "69.230")

        // when
        sut.alert(WINDOW)

        // then
        val alerts = mutableListOf<AlertCommand>()
        verify(exactly = 1) { alertManager.alert(capture(alerts)) }
        assertThat(alerts.single()).isEqualTo(
            GameVersionAlertMessage.of(
                repository = REPOSITORY,
                commitSha = COMMIT_SHA,
                committedAt = COMMITTED_AT,
                gameVersions = listOf("70.648"),
            ),
        )
    }

    @Test
    fun `새 게임 버전 폴더가 없는 커밋은 알리지 않는다`() {
        // given
        givenCommits(GitHubCommit(sha = COMMIT_SHA, committedAt = COMMITTED_AT, parentShas = listOf(PARENT_SHA)))
        givenFolders(COMMIT_SHA, ".github", "69.230", "70.648")
        givenFolders(PARENT_SHA, ".github", "69.230", "70.648")

        // when
        sut.alert(WINDOW)

        // then
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    @Test
    fun `병합 커밋은 첫째 부모와 견준다`() {
        // given
        givenCommits(GitHubCommit(sha = COMMIT_SHA, committedAt = COMMITTED_AT, parentShas = listOf("p1", "p2")))
        givenFolders(COMMIT_SHA, "69.230", "70.648")
        givenFolders("p1", "69.230", "70.648")

        // when
        sut.alert(WINDOW)

        // then
        verify(exactly = 1) { gitHubClient.getFolderNames(REPOSITORY, "p1") }
        verify(exactly = 0) { gitHubClient.getFolderNames(REPOSITORY, "p2") }
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    @Test
    fun `구간 끝 시각의 커밋은 이 구간에서 보지 않는다`() {
        // given
        givenCommits(GitHubCommit(sha = COMMIT_SHA, committedAt = WINDOW_END, parentShas = listOf(PARENT_SHA)))

        // when
        sut.alert(WINDOW)

        // then
        verify(exactly = 0) { gitHubClient.getFolderNames(any(), any()) }
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    @Test
    fun `부모가 없는 커밋은 견주지 않는다`() {
        // given
        givenCommits(GitHubCommit(sha = COMMIT_SHA, committedAt = COMMITTED_AT, parentShas = emptyList()))

        // when
        sut.alert(WINDOW)

        // then
        verify(exactly = 0) { gitHubClient.getFolderNames(any(), any()) }
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    @Test
    fun `커밋마다 따로 알린다`() {
        // given
        val later = Instant.parse("2026-11-04T20:00:00Z")
        givenCommits(
            GitHubCommit(sha = "second", committedAt = later, parentShas = listOf(COMMIT_SHA)),
            GitHubCommit(sha = COMMIT_SHA, committedAt = COMMITTED_AT, parentShas = listOf(PARENT_SHA)),
        )
        givenFolders("second", "69.230", "70.648", "70.649")
        givenFolders(COMMIT_SHA, "69.230", "70.648")
        givenFolders(PARENT_SHA, "69.230")

        // when
        sut.alert(WINDOW)

        // then
        val alerts = mutableListOf<AlertCommand>()
        verify(exactly = 2) { alertManager.alert(capture(alerts)) }
        assertThat(alerts).containsExactly(
            GameVersionAlertMessage.of(
                repository = REPOSITORY,
                commitSha = COMMIT_SHA,
                committedAt = COMMITTED_AT,
                gameVersions = listOf("70.648"),
            ),
            GameVersionAlertMessage.of(repository = REPOSITORY, commitSha = "second", committedAt = later, gameVersions = listOf("70.649")),
        )
    }

    @Test
    fun `같은 커밋의 폴더는 한 번만 읽는다`() {
        // given
        val later = Instant.parse("2026-11-04T20:00:00Z")
        givenCommits(
            GitHubCommit(sha = "second", committedAt = later, parentShas = listOf(COMMIT_SHA)),
            GitHubCommit(sha = COMMIT_SHA, committedAt = COMMITTED_AT, parentShas = listOf(PARENT_SHA)),
        )
        givenFolders("second", "69.230", "70.648")
        givenFolders(COMMIT_SHA, "69.230", "70.648")
        givenFolders(PARENT_SHA, "69.230")

        // when
        sut.alert(WINDOW)

        // then
        verify(exactly = 1) { gitHubClient.getFolderNames(REPOSITORY, COMMIT_SHA) }
    }

    @Test
    fun `커밋이 한도보다 많으면 폴더를 읽지 않고 알리지 않은 채 실패한다`() {
        // given
        val commits =
            (1..26).map {
                GitHubCommit(sha = "sha$it", committedAt = COMMITTED_AT.plusSeconds(it.toLong()), parentShas = listOf("parent$it"))
            }
        givenCommits(*commits.toTypedArray())

        // when & then
        assertThatThrownBy { sut.alert(WINDOW) }
            .isInstanceOf(IllegalStateException::class.java)
        verify(exactly = 0) { gitHubClient.getFolderNames(any(), any()) }
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    @Test
    fun `뒤 커밋의 폴더를 읽지 못하면 앞 커밋도 알리지 않는다`() {
        // given
        val later = Instant.parse("2026-11-04T20:00:00Z")
        givenCommits(
            GitHubCommit(sha = COMMIT_SHA, committedAt = COMMITTED_AT, parentShas = listOf(PARENT_SHA)),
            GitHubCommit(sha = "second", committedAt = later, parentShas = listOf("other-parent")),
        )
        givenFolders(COMMIT_SHA, "69.230", "70.648")
        givenFolders(PARENT_SHA, "69.230")
        every { gitHubClient.getFolderNames(REPOSITORY, "second") } throws GitHubResponseException("최상위 폴더 목록이 잘렸다")

        // when & then
        assertThatThrownBy { sut.alert(WINDOW) }
            .isInstanceOf(GitHubResponseException::class.java)
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    @Test
    fun `구간에 커밋이 없으면 알리지 않는다`() {
        // given
        givenCommits()

        // when
        sut.alert(WINDOW)

        // then
        verify(exactly = 0) { alertManager.alert(any()) }
    }

    @Test
    fun `GitHub 을 읽지 못하면 예외가 그대로 나온다`() {
        // given
        every { gitHubClient.getCommits(repository = any(), branch = any(), since = any(), until = any()) } throws
            GitHubResponseException("모양이 다르다")

        // when & then
        assertThatThrownBy { sut.alert(1L) }
            .isInstanceOf(GitHubResponseException::class.java)
    }

    private fun givenCommits(vararg commits: GitHubCommit) {
        every { gitHubClient.getCommits(repository = REPOSITORY, branch = "master", since = WINDOW_START, until = WINDOW_END) } returns
            commits.toList()
    }

    private fun givenFolders(
        sha: String,
        vararg names: String,
    ) {
        every { gitHubClient.getFolderNames(REPOSITORY, sha) } returns names.toSet()
    }

    companion object {
        private const val REPOSITORY = "tailsjs/brawl-stars-assets"
        private const val WINDOW = 20_762L
        private val WINDOW_START = Instant.parse("2026-11-04T00:40:00Z")
        private val WINDOW_END = Instant.parse("2026-11-05T00:40:00Z")
        private const val COMMIT_SHA = "437af4bf141583719a77f4fc83d8763154191484"
        private const val PARENT_SHA = "cc307ff0000000000000000000000000000000000"
        private val COMMITTED_AT = Instant.parse("2026-11-04T18:22:32Z")
    }
}

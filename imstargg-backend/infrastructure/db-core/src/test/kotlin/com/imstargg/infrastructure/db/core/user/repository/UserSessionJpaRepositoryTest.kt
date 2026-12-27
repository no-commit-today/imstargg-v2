package com.imstargg.infrastructure.db.core.user.repository

import com.imstargg.DbCoreContextTest
import com.imstargg.infrastructure.db.core.test.fixture.UserEntityFixture.Companion.aUserEntity
import com.imstargg.infrastructure.db.core.test.fixture.UserSessionEntityFixture.Companion.aUserSessionEntity
import jakarta.persistence.EntityManager
import org.assertj.core.api.Assertions.assertThat
import org.hibernate.Hibernate
import org.junit.jupiter.api.Test

class UserSessionJpaRepositoryTest(
    private val sut: UserSessionJpaRepository,
    private val userJpaRepository: UserJpaRepository,
    private val entityManager: EntityManager,
) : DbCoreContextTest() {
    @Test
    fun `토큰 해시로 세션과 사용자를 함께 찾는다`() {
        // given
        val first = userJpaRepository.save(aUserEntity().withProviderUserId("google-user-1").build())
        val second = userJpaRepository.save(aUserEntity().withProviderUserId("google-user-2").build())
        sut.save(aUserSessionEntity(first).withTokenHash("a".repeat(64)).build())
        sut.save(aUserSessionEntity(second).withTokenHash("b".repeat(64)).build())
        entityManager.flush()
        entityManager.clear()

        // when
        val result = sut.findWithUserByTokenHash("a".repeat(64))

        // then
        assertThat(result!!.user.id).isEqualTo(first.id)
        assertThat(Hibernate.isInitialized(result.user)).isTrue()
    }

    @Test
    fun `모르는 해시면 없다`() {
        // given
        val user = userJpaRepository.save(aUserEntity().build())
        sut.save(aUserSessionEntity(user).withTokenHash("a".repeat(64)).build())
        entityManager.flush()
        entityManager.clear()

        // when
        val result = sut.findWithUserByTokenHash("c".repeat(64))

        // then
        assertThat(result).isNull()
    }

    @Test
    fun `사용자 행이 없는 세션은 찾지 않는다`() {
        // given
        val user = userJpaRepository.save(aUserEntity().build())
        sut.save(aUserSessionEntity(user).withTokenHash("a".repeat(64)).build())
        entityManager.flush()
        userJpaRepository.deleteAllByIdInBatch(listOf(user.id!!))
        entityManager.flush()
        entityManager.clear()

        // when
        val result = sut.findWithUserByTokenHash("a".repeat(64))

        // then
        assertThat(result).isNull()
    }
}

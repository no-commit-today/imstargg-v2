package com.imstargg.batch.brawlstars.implement.profile

import com.imstargg.client.brawlstars.response.ClubMemberResponse
import com.imstargg.client.brawlstars.response.ClubResponse
import com.imstargg.infrastructure.db.core.brawlstars.player.ClubEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.ClubMemberEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubMemberJpaRepository
import org.springframework.stereotype.Component
import org.springframework.transaction.annotation.Transactional

/**
 * 저장된 적 없는 클럽의 정보와 멤버를 넣는다. 있는 줄은 고치지 않는다: 같은 태그가 있으면 유니크 제약으로 실패한다.
 *
 * 값을 옮기는 규칙은 워커의 `Club` 과 같아야 한다. 앱마다 모델을 따로 두므로 코드를 공유하지 않고 테스트로 고정한다.
 */
@Component
class ClubProfileWriter(
    private val clubJpaRepository: ClubJpaRepository,
    private val clubMemberJpaRepository: ClubMemberJpaRepository,
) {
    @Transactional
    fun write(response: ClubResponse) {
        val club = clubJpaRepository.save(response.toEntity())
        clubMemberJpaRepository.saveAll(response.members.map { it.toEntity(club) })
    }

    private fun ClubResponse.toEntity() =
        ClubEntity(
            brawlStarsTag = tag,
            badgeBrawlStarsId = badgeId,
            name = name,
            description = description,
            type = type,
            requiredTrophies = requiredTrophies,
            trophies = trophies,
            familyFriendly = isFamilyFriendly,
        )

    private fun ClubMemberResponse.toEntity(club: ClubEntity) =
        ClubMemberEntity(
            club = club,
            brawlStarsTag = tag,
            name = name,
            nameColor = nameColor,
            role = role,
            trophies = trophies,
            iconBrawlStarsId = icon.id,
        )
}

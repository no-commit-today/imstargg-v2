package com.imstargg.core.application.brawlstars

import com.imstargg.core.domain.OffsetLimit
import com.imstargg.core.domain.Slice
import com.imstargg.core.domain.brawlstars.BrawlStarsId
import com.imstargg.core.domain.brawlstars.BrawlStarsTag
import com.imstargg.core.domain.brawlstars.player.Club
import com.imstargg.core.domain.brawlstars.player.ClubMember
import com.imstargg.core.enums.ClubMemberRole
import com.imstargg.core.enums.ClubStatus
import com.imstargg.core.enums.ClubType
import com.imstargg.core.enums.EnumCodeType
import com.imstargg.core.infrastructure.jpa.toPageable
import com.imstargg.core.infrastructure.jpa.toSlice
import com.imstargg.infrastructure.db.core.brawlstars.player.ClubEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.ClubMemberEntity
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.ClubMemberJpaRepository
import org.springframework.stereotype.Repository
import org.springframework.transaction.annotation.Transactional
import org.springframework.data.domain.Slice as SpringDataSlice

@Repository
@Transactional(readOnly = true)
class ClubRepository(
    private val clubJpaRepository: ClubJpaRepository,
    private val clubMemberJpaRepository: ClubMemberJpaRepository,
    private val brawlStarsImageRepositoryWithCache: BrawlStarsImageRepositoryWithCache,
) {
    fun isDeleted(tag: BrawlStarsTag): Boolean {
        val entity = clubJpaRepository.findByBrawlStarsTag(tag.value) ?: return false
        return entity.status == ClubStatus.DELETED
    }

    fun find(tag: BrawlStarsTag): Club? {
        val clubEntity = clubJpaRepository.findByBrawlStarsTag(tag.value) ?: return null
        val memberEntities = clubMemberJpaRepository.findAllByClub(clubEntity)
        return toClub(
            entity = clubEntity,
            members = memberEntities,
            badgeImageUrls = brawlStarsImageRepositoryWithCache.findClubBadgeImageUrls(),
            iconImageUrls = brawlStarsImageRepositoryWithCache.findPlayerIconImageUrls(),
        )
    }

    fun searchByTag(
        tagPrefix: BrawlStarsTag,
        offsetLimit: OffsetLimit,
    ): Slice<Club> {
        val slice =
            clubJpaRepository.findAllByBrawlStarsTagStartingWithOrderByTrophiesDescBrawlStarsTagAsc(
                brawlStarsTag = tagPrefix.value,
                pageable = offsetLimit.toPageable(),
            )
        return toClubSlice(slice)
    }

    fun searchByName(
        namePrefix: String,
        offsetLimit: OffsetLimit,
    ): Slice<Club> {
        val slice =
            clubJpaRepository.findAllByNameStartingWithOrderByTrophiesDescBrawlStarsTagAsc(
                name = namePrefix,
                pageable = offsetLimit.toPageable(),
            )
        return toClubSlice(slice)
    }

    private fun toClubSlice(slice: SpringDataSlice<ClubEntity>): Slice<Club> {
        val entities = slice.content
        val membersByClubId =
            if (entities.isEmpty()) {
                emptyMap()
            } else {
                clubMemberJpaRepository.findAllByClubIn(entities).groupBy { it.club.id }
            }
        val badgeImageUrls = brawlStarsImageRepositoryWithCache.findClubBadgeImageUrls()
        val iconImageUrls = brawlStarsImageRepositoryWithCache.findPlayerIconImageUrls()
        return slice
            .map {
                toClub(
                    entity = it,
                    members = membersByClubId[it.id] ?: emptyList(),
                    badgeImageUrls = badgeImageUrls,
                    iconImageUrls = iconImageUrls,
                )
            }.toSlice()
    }

    private fun toClub(
        entity: ClubEntity,
        members: List<ClubMemberEntity>,
        badgeImageUrls: Map<BrawlStarsId, String>,
        iconImageUrls: Map<BrawlStarsId, String>,
    ): Club =
        Club(
            tag = BrawlStarsTag(entity.brawlStarsTag),
            name = entity.name,
            description = entity.description,
            type = EnumCodeType.findByCode<ClubType>(entity.type) ?: ClubType.UNKNOWN,
            badgeId = BrawlStarsId(entity.badgeBrawlStarsId),
            badgeImageUrl = badgeImageUrls[BrawlStarsId(entity.badgeBrawlStarsId)],
            requiredTrophies = entity.requiredTrophies,
            trophies = entity.trophies,
            members = members.map { toClubMember(it, iconImageUrls) },
        )

    private fun toClubMember(
        entity: ClubMemberEntity,
        iconImageUrls: Map<BrawlStarsId, String>,
    ): ClubMember =
        ClubMember(
            tag = BrawlStarsTag(entity.brawlStarsTag),
            name = entity.name,
            nameColor = entity.nameColor,
            role = EnumCodeType.findByCode<ClubMemberRole>(entity.role) ?: ClubMemberRole.UNKNOWN,
            trophies = entity.trophies,
            iconId = BrawlStarsId(entity.iconBrawlStarsId),
            iconImageUrl = iconImageUrls[BrawlStarsId(entity.iconBrawlStarsId)],
        )
}

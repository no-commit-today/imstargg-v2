package com.imstargg.api.brawlstars.application

import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.brawlstars.domain.player.Club
import com.imstargg.api.brawlstars.domain.player.ClubSearch
import com.imstargg.api.brawlstars.implement.ClubRepository
import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import com.imstargg.api.support.OffsetLimit
import com.imstargg.api.support.Slice
import org.springframework.stereotype.Service

@Service
class ClubService(
    private val clubRepository: ClubRepository,
) {
    fun get(tag: BrawlStarsTag): Club =
        clubRepository.find(tag)
            ?: throw CoreException(ErrorType.NOT_FOUND, "tag=$tag")

    fun isDeleted(tag: BrawlStarsTag): Boolean = clubRepository.isDeleted(tag)

    fun search(
        search: ClubSearch,
        offsetLimit: OffsetLimit,
    ): Slice<Club> =
        if (BrawlStarsTag.isValid(search.query)) {
            clubRepository.searchByTag(BrawlStarsTag(search.query), offsetLimit)
        } else {
            clubRepository.searchByName(search.query, offsetLimit)
        }
}

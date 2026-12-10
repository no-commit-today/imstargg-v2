package com.imstargg.api.statistics.application

import com.imstargg.api.statistics.domain.StatsPatch
import com.imstargg.api.statistics.implement.StatsPatchRepositoryWithCache
import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import org.springframework.stereotype.Service
import java.time.LocalDate

@Service
class StatsPatchService(
    private val statsPatchRepository: StatsPatchRepositoryWithCache,
) {
    fun getRecentPatches(): List<StatsPatch> = statsPatchRepository.findStatsPatches().recent()

    /** 최근 목록 밖이어도 선택할 수 있는 패치면 받는다. */
    fun getPatch(patchDate: LocalDate): StatsPatch =
        statsPatchRepository.findStatsPatches().find(patchDate)
            ?: throw CoreException(ErrorType.NOT_FOUND, "patchDate=$patchDate")
}

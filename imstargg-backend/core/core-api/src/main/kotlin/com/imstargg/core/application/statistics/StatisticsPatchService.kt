package com.imstargg.core.application.statistics

import com.imstargg.core.domain.statistics.StatisticsPatch
import com.imstargg.core.error.CoreException
import com.imstargg.core.error.ErrorType
import org.springframework.stereotype.Service
import java.time.LocalDate

@Service
class StatisticsPatchService(
    private val statisticsPatchRepository: StatisticsPatchRepositoryWithCache,
) {
    fun getRecentPatches(): List<StatisticsPatch> = statisticsPatchRepository.findStatisticsPatches().recent()

    /** 최근 목록 밖이어도 선택할 수 있는 패치면 받는다. */
    fun getPatch(patchDate: LocalDate): StatisticsPatch =
        statisticsPatchRepository.findStatisticsPatches().find(patchDate)
            ?: throw CoreException(ErrorType.NOT_FOUND, "patchDate=$patchDate")
}

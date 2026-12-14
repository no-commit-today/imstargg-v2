package com.imstargg.batch.brawlstars.job.collection

import com.imstargg.infrastructure.db.core.brawlstars.patch.BrawlStarsPatchRegistrationPolicy
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class PartitionRetentionLookbackTest {
    /**
     * 범위 맞추기는 패치일 등록 기한 안의 날짜를 원본에서 다시 읽는다.
     * 원본 보관이 기한보다 짧으면 기한 안에 등록된 패치의 통계가 지워진 원본으로 조용히 불완전해진다.
     */
    @Test
    fun `원본 보관 일수가 패치일 등록 기한보다 길다`() {
        assertThat(PartitionManageJobConfig.RETENTION_DAYS.toLong())
            .isGreaterThan(BrawlStarsPatchRegistrationPolicy.REGISTRATION_DEADLINE_DAYS)
    }

    /**
     * 등록 잡은 인자 날짜 `d`(실행일의 전날)와 `d−7` 을 전체 수집 전투에서 읽는다.
     * 보관이 그보다 짧으면 등록 잡이 읽기 전에 그 날짜의 파티션이 지워진다(설계 결정 25: 9일 이상).
     */
    @Test
    fun `전체 수집 전투의 보관은 등록 잡이 다시 읽는 날짜보다 길다`() {
        assertThat(PartitionManageJobConfig.FULL_BATTLE_RETENTION_DAYS.toLong())
            .isGreaterThanOrEqualTo(CollectionPlayerSyncJobConfig.LOOKBACK_DAYS + 2)
    }
}

package com.imstargg.batch.brawlstars.job

import com.imstargg.batch.brawlstars.implement.BrawlStarsJobNames
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class BrawlStarsJobNamesTest {
    @Test
    fun `잡 구성의 잡 이름은 운영 CronJob 이 부르는 이름 그대로다`() {
        assertThat(BrawlStarsApiListSyncJobConfig.JOB_NAME).isEqualTo("brawlStarsApiListSyncJob")
        assertThat(BattleEventRotationSyncJobConfig.JOB_NAME).isEqualTo("battleEventRotationSyncJob")
        assertThat(BrawlStarsApiSpecTrackJobConfig.JOB_NAME).isEqualTo("brawlStarsApiSpecTrackJob")
        assertThat(RankingProfileCollectJobConfig.JOB_NAME).isEqualTo("rankingProfileCollectJob")
    }

    @Test
    fun `태스크가 쓰는 잡·스텝 이름은 잡 구성이 만드는 이름 그대로다`() {
        assertThat(BrawlStarsJobNames.BRAWL_STARS_API_LIST_SYNC_JOB).isEqualTo("brawlStarsApiListSyncJob")
        assertThat(BrawlStarsJobNames.BATTLE_EVENT_ROTATION_SYNC_JOB).isEqualTo("battleEventRotationSyncJob")
        assertThat(BrawlStarsJobNames.BRAWL_STARS_API_SPEC_TRACK_JOB).isEqualTo("brawlStarsApiSpecTrackJob")
        assertThat(BrawlStarsJobNames.CLUB_RANKING_COLLECT_STEP).isEqualTo("clubRankingCollectStep")
        assertThat(BrawlStarsJobNames.PLAYER_RANKING_COLLECT_STEP).isEqualTo("playerRankingCollectStep")
        assertThat(BrawlStarsJobNames.BRAWLER_RANKING_COLLECT_STEP).isEqualTo("brawlerRankingCollectStep")
        assertThat(BrawlStarsJobNames.CLUB_PROFILE_COLLECT_STEP).isEqualTo("clubProfileCollectStep")
        assertThat(BrawlStarsJobNames.PLAYER_PROFILE_COLLECT_STEP).isEqualTo("playerProfileCollectStep")
    }
}

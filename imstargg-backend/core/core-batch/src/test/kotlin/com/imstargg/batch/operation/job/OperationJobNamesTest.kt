package com.imstargg.batch.operation.job

import com.imstargg.batch.operation.implement.OperationJobNames
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class OperationJobNamesTest {
    @Test
    fun `잡 구성의 잡 이름은 운영 CronJob 이 부르는 이름 그대로다`() {
        assertThat(BattleEventRegistrationAlertJobConfig.JOB_NAME).isEqualTo("battleEventRegistrationAlertJob")
        assertThat(BattleEventRotationAlertJobConfig.JOB_NAME).isEqualTo("battleEventRotationAlertJob")
        assertThat(GameVersionAlertJobConfig.JOB_NAME).isEqualTo("gameVersionAlertJob")
        assertThat(BrawlerSyncJobConfig.JOB_NAME).isEqualTo("brawlerSyncJob")
        assertThat(BattleEventModeSyncJobConfig.JOB_NAME).isEqualTo("battleEventModeSyncJob")
    }

    @Test
    fun `태스크와 Writer 가 쓰는 잡 이름도 운영 CronJob 이 부르는 이름 그대로다`() {
        assertThat(OperationJobNames.BATTLE_EVENT_REGISTRATION_ALERT_JOB).isEqualTo("battleEventRegistrationAlertJob")
        assertThat(OperationJobNames.BATTLE_EVENT_ROTATION_ALERT_JOB).isEqualTo("battleEventRotationAlertJob")
        assertThat(OperationJobNames.GAME_VERSION_ALERT_JOB).isEqualTo("gameVersionAlertJob")
        assertThat(OperationJobNames.BRAWLER_SYNC_JOB).isEqualTo("brawlerSyncJob")
        assertThat(OperationJobNames.BATTLE_EVENT_MODE_SYNC_JOB).isEqualTo("battleEventModeSyncJob")
    }
}

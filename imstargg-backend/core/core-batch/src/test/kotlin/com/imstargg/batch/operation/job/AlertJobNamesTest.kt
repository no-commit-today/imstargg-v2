package com.imstargg.batch.operation.job

import com.imstargg.batch.operation.implement.AlertJobNames
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.Test

class AlertJobNamesTest {
    @Test
    fun `알림 잡 이름은 운영 CronJob 이 부르는 이름 그대로다`() {
        assertThat(BattleEventRegistrationAlertJobConfig.JOB_NAME).isEqualTo("battleEventRegistrationAlertJob")
        assertThat(BattleEventRotationAlertJobConfig.JOB_NAME).isEqualTo("battleEventRotationAlertJob")
        assertThat(GameVersionAlertJobConfig.JOB_NAME).isEqualTo("gameVersionAlertJob")
        assertThat(AlertJobNames.BATTLE_EVENT_REGISTRATION).isEqualTo(BattleEventRegistrationAlertJobConfig.JOB_NAME)
        assertThat(AlertJobNames.BATTLE_EVENT_ROTATION).isEqualTo(BattleEventRotationAlertJobConfig.JOB_NAME)
        assertThat(AlertJobNames.GAME_VERSION).isEqualTo(GameVersionAlertJobConfig.JOB_NAME)
    }
}

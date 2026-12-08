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
    }

    @Test
    fun `태스크와 Writer 가 쓰는 잡 이름도 운영 CronJob 이 부르는 이름 그대로다`() {
        assertThat(AlertJobNames.BATTLE_EVENT_REGISTRATION).isEqualTo("battleEventRegistrationAlertJob")
        assertThat(AlertJobNames.BATTLE_EVENT_ROTATION).isEqualTo("battleEventRotationAlertJob")
        assertThat(AlertJobNames.GAME_VERSION).isEqualTo("gameVersionAlertJob")
    }
}

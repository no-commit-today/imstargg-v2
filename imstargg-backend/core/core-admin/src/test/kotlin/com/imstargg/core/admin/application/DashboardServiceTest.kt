package com.imstargg.core.admin.application

import com.imstargg.CoreAdminContextTest
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageEntity
import com.imstargg.infrastructure.db.core.brawlstars.BrawlStarsImageType
import com.imstargg.infrastructure.db.core.brawlstars.event.BattleEventModeEntity
import com.imstargg.infrastructure.db.core.brawlstars.event.repository.BattleEventModeJpaRepository
import com.imstargg.infrastructure.db.core.brawlstars.repository.BrawlStarsImageJpaRepository
import com.imstargg.infrastructure.db.core.test.CleanUp
import org.assertj.core.api.Assertions.assertThat
import org.junit.jupiter.api.AfterEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.context.annotation.Import

@Import(ImageTargetFixture::class)
class DashboardServiceTest
    @Autowired
    constructor(
        private val sut: DashboardService,
        private val imageJpaRepository: BrawlStarsImageJpaRepository,
        private val battleEventModeJpaRepository: BattleEventModeJpaRepository,
        private val targets: ImageTargetFixture,
        private val cleanUp: CleanUp,
    ) : CoreAdminContextTest() {
        @AfterEach
        fun tearDown() {
            cleanUp.all()
        }

        @Test
        fun `플레이어 아이콘과 클럽 배지는 등록 대상 수와 그중 등록된 수를 센다`() {
            // given
            targets.player(28000001L)
            targets.playerRankingItem(28000002L)
            targets.brawlerRankingItem(28000003L)
            targets.club(8000001L)
            targets.clubRankingItem(8000002L)
            register(BrawlStarsImageType.PLAYER_ICON, 28000002L)
            register(BrawlStarsImageType.PLAYER_ICON, 28000999L)
            register(BrawlStarsImageType.CLUB_BADGE, 8000001L)
            register(BrawlStarsImageType.CLUB_BADGE, 8000002L)

            // when
            val summary = sut.getSummary()

            // then
            assertThat(summary.playerIconTotal).isEqualTo(3)
            assertThat(summary.playerIconWithImage).isEqualTo(1)
            assertThat(summary.clubBadgeTotal).isEqualTo(2)
            assertThat(summary.clubBadgeWithImage).isEqualTo(2)
        }

        @Test
        fun `기존 숫자는 그대로 센다`() {
            // given
            battleEventModeJpaRepository.save(BattleEventModeEntity(brawlStarsId = 0L, brawlStarsName = "gemGrab"))
            register(BrawlStarsImageType.BATTLE_EVENT_MODE_ICON, 0L)

            // when
            val summary = sut.getSummary()

            // then
            assertThat(summary.eventModeTotal).isEqualTo(1)
            assertThat(summary.eventModeWithIcon).isEqualTo(1)
            assertThat(summary.playerIconTotal).isEqualTo(0)
        }

        private fun register(
            type: BrawlStarsImageType,
            brawlStarsId: Long,
        ) {
            imageJpaRepository.save(
                BrawlStarsImageEntity(
                    type = type,
                    brawlStarsId = brawlStarsId,
                    storedName = BrawlStarsImageEntity.storedName(type, brawlStarsId, "png"),
                ),
            )
        }
    }

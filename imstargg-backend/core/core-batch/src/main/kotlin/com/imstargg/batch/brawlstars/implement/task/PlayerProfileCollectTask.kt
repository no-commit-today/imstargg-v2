package com.imstargg.batch.brawlstars.implement.task

import com.imstargg.batch.brawlstars.implement.BrawlStarsJobNames
import com.imstargg.batch.brawlstars.implement.profile.PlayerProfileWriter
import com.imstargg.batch.brawlstars.implement.profile.RankingProfileCollectExecutor
import com.imstargg.batch.brawlstars.implement.profile.RankingProfileCollectOutcome
import com.imstargg.batch.brawlstars.implement.profile.RankingProfileTargetReader
import com.imstargg.client.brawlstars.BrawlStarsClient
import com.imstargg.infrastructure.db.core.brawlstars.player.repository.PlayerJpaRepository
import org.springframework.dao.DataIntegrityViolationException
import org.springframework.stereotype.Component
import org.springframework.web.client.HttpClientErrorException

/** 랭킹에 오른 플레이어 가운데 저장된 적 없는 것의 프로필을 받아 넣는다. */
@Component
class PlayerProfileCollectTask(
    private val rankingProfileTargetReader: RankingProfileTargetReader,
    private val rankingProfileCollectExecutor: RankingProfileCollectExecutor,
    private val brawlStarsClient: BrawlStarsClient,
    private val playerProfileWriter: PlayerProfileWriter,
    private val playerJpaRepository: PlayerJpaRepository,
) {
    fun collect() {
        rankingProfileCollectExecutor.execute(
            stepName = STEP_NAME,
            tags = rankingProfileTargetReader.readPlayerTags(),
            collect = ::collectOne,
        )
    }

    private fun collectOne(tag: String): RankingProfileCollectOutcome {
        val response =
            try {
                brawlStarsClient.getPlayerInformation(tag)
            } catch (_: HttpClientErrorException.NotFound) {
                return RankingProfileCollectOutcome.NOT_FOUND
            }
        return try {
            playerProfileWriter.write(response)
            RankingProfileCollectOutcome.SAVED
        } catch (ex: DataIntegrityViolationException) {
            // 길이를 넘는 값도 같은 예외다. 그 태그의 줄이 있을 때만 다른 쪽이 먼저 저장한 것이다
            if (playerJpaRepository.findByBrawlStarsTag(tag) == null) throw ex
            RankingProfileCollectOutcome.ALREADY_SAVED
        }
    }

    private companion object {
        const val STEP_NAME = BrawlStarsJobNames.PLAYER_PROFILE_COLLECT_STEP
    }
}

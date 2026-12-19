package com.imstargg.batch.brawlstars.implement.collection

import com.imstargg.infrastructure.db.core.brawlstars.collection.BaseCollectionBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionBattleTeamPlayerTable
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionFullBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionRankBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.CollectionResultBattleEntity
import com.imstargg.infrastructure.db.core.brawlstars.collection.repository.CollectionBattleTeamPlayerJdbcRepository
import org.springframework.stereotype.Component
import java.time.LocalDate

/**
 * 수집 전투에서 팀원의 태그만 읽는다.
 * teams 문서가 있는 전투는 문서에서, 없는 전투는 팀원 행에서 읽는다. 전체 수집 전투는 팀원 행에서만 읽는다.
 */
@Component
class CollectionBattlePlayerTagReader(
    private val teamPlayerRepository: CollectionBattleTeamPlayerJdbcRepository,
) {
    fun rankTagsOf(battles: List<CollectionRankBattleEntity>): Set<String> =
        tagsOf(CollectionBattleTeamPlayerTable.RANK, battles) { it.id!! }

    fun resultTagsOf(battles: List<CollectionResultBattleEntity>): Set<String> =
        tagsOf(CollectionBattleTeamPlayerTable.RESULT, battles) {
            it.id!!
        }

    /**
     * 전체 수집 전투의 태그. 헤더에 teams 문서가 없어 팀원 행(순번 0 행, 플레이어마다 한 행)에서만 읽는다.
     * 묶음의 날짜들과 ID 범위로 한 번 읽고 묶음에 든 전투의 것만 남긴다.
     */
    fun fullTagsOf(battles: List<CollectionFullBattleEntity>): Set<String> {
        if (battles.isEmpty()) return emptySet()
        val battleIds = battles.mapTo(HashSet(battles.size * 2)) { it.id!! }
        val battleDates = battles.mapTo(HashSet()) { it.battleDate }

        val tags = LinkedHashSet<String>()
        val foundIds = HashSet<Long>(battleIds.size * 2)
        for (row in teamPlayerRepository.findAllFullBattlePlayerTags(
            battleDates = battleDates,
            fromBattleId = battleIds.min(),
            toBattleId = battleIds.max(),
        )) {
            if (row.battleId !in battleIds) continue
            foundIds.add(row.battleId)
            tags.add(row.brawlStarsTag)
        }
        for (id in battleIds) {
            check(id in foundIds) { "팀원 행이 없는 전체 수집 전투입니다. battleId=$id" }
        }
        return tags
    }

    private fun <T : BaseCollectionBattleEntity> tagsOf(
        table: CollectionBattleTeamPlayerTable,
        battles: List<T>,
        idOf: (T) -> Long,
    ): Set<String> {
        val tags = LinkedHashSet<String>()
        val rowTargetIds = HashSet<Long>()
        val battleDates = HashSet<LocalDate>()
        var fromBattleId = Long.MAX_VALUE
        var toBattleId = Long.MIN_VALUE
        for (battle in battles) {
            val document = battle.teams
            if (document != null) {
                document.forEach { team -> team.forEach { tags.add(it.brawlStarsTag) } }
                continue
            }
            val id = idOf(battle)
            rowTargetIds.add(id)
            battleDates.add(battle.battleDate)
            if (id < fromBattleId) fromBattleId = id
            if (id > toBattleId) toBattleId = id
        }
        if (rowTargetIds.isEmpty()) return tags

        val foundIds = HashSet<Long>(rowTargetIds.size * 2)
        for (row in teamPlayerRepository.findAll(
            table = table,
            battleDates = battleDates,
            fromBattleId = fromBattleId,
            toBattleId = toBattleId,
        )) {
            if (row.battleId !in rowTargetIds) continue
            foundIds.add(row.battleId)
            tags.add(row.brawlStarsTag)
        }
        for (id in rowTargetIds) {
            check(id in foundIds) {
                "teams 문서도 팀원 행도 없는 전투입니다. table=${table.tableName}, battleId=$id"
            }
        }
        return tags
    }
}

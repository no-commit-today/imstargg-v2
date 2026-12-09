package com.imstargg.infrastructure.db.core.brawlstars.collection

import com.imstargg.core.enums.BattleType
import com.imstargg.core.enums.EnumCodeType
import com.imstargg.infrastructure.db.core.BaseTimeEntity
import com.imstargg.support.datetime.toKoreaLocalDate
import jakarta.persistence.Column
import jakarta.persistence.MappedSuperclass
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.type.SqlTypes
import java.time.Instant
import java.time.LocalDate

@MappedSuperclass
abstract class BaseCollectionBattleEntity(
    @Column(name = "battle_key", updatable = false, nullable = false)
    val battleKey: String,
    @Column(name = "battle_at", updatable = false, nullable = false)
    val battleAt: Instant,
    @Column(name = "event_brawlstars_id", updatable = false, nullable = false)
    val eventBrawlStarsId: Long,
    @Column(name = "event_mode_brawlstars_id", updatable = false, nullable = false)
    val eventModeBrawlStarsId: Long,
    @Column(name = "event_map", length = 65, updatable = false, nullable = false)
    val eventMap: String,
    @Column(name = "mode", length = 65, updatable = false, nullable = false)
    val mode: String,
    @Column(name = "type", length = 65, updatable = false, nullable = false)
    val type: String,
    @Column(name = "player_brawlstars_tag", length = 45, updatable = false, nullable = false)
    val playerBrawlStarsTag: String,
    /**
     * 옛 저장 모양(팀 JSON 문서). 2026-11-19(81527c7b) 뒤로 새로 쓰는 전투는 모두 `null` 이고 팀원은 팀원 행 테이블에 있다.
     * core-batch 의 `StatsBattleAssembler`·`CollectionBattlePlayerTagReader` 는 값이 있으면 문서를, 없으면 팀원 행을 읽는다.
     * 2026.11.3 이전 core-batch 로 되돌릴 때 쓰는 되살리기 SQL(`V261119f` 끝 주석)이 이 컬럼을 채운다.
     *
     * 지울 조건: 두 헤더 테이블에서 `select max(battle_date) … where teams is not null` 이 원본 보관 기간(45일,
     * core-batch `PartitionManageJobConfig.RETENTION_DAYS`)보다 오래되고, 위 되돌리기 창을 닫기로 정한 뒤.
     * 그때 이 컬럼·두 읽기 분기·되살리기 SQL 을 함께 걷는다.
     */
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "teams", updatable = false, nullable = true)
    val teams: List<List<CollectionBattleEntityTeamPlayer>>?,
    @Column(name = "event_mode", length = 65, updatable = false, nullable = false)
    val eventMode: String = "",
    @Column(name = "trophy_change", updatable = false, nullable = false)
    val trophyChange: Int = 0,
) : BaseTimeEntity() {
    @Column(name = "battle_date", updatable = false, nullable = false)
    val battleDate: LocalDate = battleAt.toKoreaLocalDate()

    init {
        val battleType = EnumCodeType.findByCode<BattleType>(type)
        require(battleType != BattleType.FRIENDLY) {
            "FRIENDLY 전투는 통계 대상이 아닙니다. battleKey=$battleKey, type=$type"
        }
    }
}

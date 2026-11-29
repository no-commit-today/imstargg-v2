package com.imstargg.infrastructure.db.core.brawlstars.brawler

import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.GeneratedValue
import jakarta.persistence.GenerationType
import jakarta.persistence.Id
import jakarta.persistence.Index
import jakarta.persistence.Table
import org.hibernate.annotations.JdbcTypeCode
import org.hibernate.type.SqlTypes

/** 브롤러 정보 문서. 브롤러마다 하나를 두고, 문서는 통째로 담는다. */
@Entity
@Table(
    name = "brawler_info",
    indexes = [
        Index(name = "uk_brawler_info__brawler_brawlstars_id", columnList = "brawler_brawlstars_id", unique = true),
    ],
)
class BrawlerInfoEntity(
    @Column(name = "brawler_brawlstars_id", updatable = false, nullable = false)
    val brawlerBrawlStarsId: Long,
    document: Map<String, Any?>,
    documentVersion: Int,
    gameVersion: String,
) : BaseTimeEntity() {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "brawler_info_id")
    val id: Long? = null

    @JdbcTypeCode(SqlTypes.JSON)
    @Column(name = "document", nullable = false)
    var document: Map<String, Any?> = document
        protected set

    @Column(name = "document_version", nullable = false)
    var documentVersion: Int = documentVersion
        protected set

    @Column(name = "game_version", length = 45, nullable = false)
    var gameVersion: String = gameVersion
        protected set

    fun update(
        document: Map<String, Any?>,
        documentVersion: Int,
        gameVersion: String,
    ) {
        this.document = document
        this.documentVersion = documentVersion
        this.gameVersion = gameVersion
    }
}

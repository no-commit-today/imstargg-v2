package com.imstargg.infrastructure.db.core.test.fixture

import com.imstargg.infrastructure.db.core.brawlstars.brawler.BrawlerInfoEntity

class BrawlerInfoEntityFixture {
    private var brawlerBrawlStarsId: Long = 16000000L
    private var document: Map<String, Any?> =
        mapOf(
            "brawlStarsId" to 16000000L,
            "documentVersion" to 1,
            "gameVersion" to "63.199",
            "level" to 11,
        )
    private var documentVersion: Int = 1
    private var gameVersion: String = "63.199"

    companion object {
        fun aBrawlerInfoEntity() = BrawlerInfoEntityFixture()
    }

    fun withBrawlerBrawlStarsId(value: Long) = apply { brawlerBrawlStarsId = value }

    fun withDocument(value: Map<String, Any?>) = apply { document = value }

    fun withDocumentVersion(value: Int) = apply { documentVersion = value }

    fun withGameVersion(value: String) = apply { gameVersion = value }

    fun build() =
        BrawlerInfoEntity(
            brawlerBrawlStarsId = brawlerBrawlStarsId,
            document = document,
            documentVersion = documentVersion,
            gameVersion = gameVersion,
        )
}

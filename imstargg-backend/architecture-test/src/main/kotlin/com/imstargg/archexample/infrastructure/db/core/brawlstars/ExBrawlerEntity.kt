package com.imstargg.archexample.infrastructure.db.core.brawlstars

import jakarta.persistence.Entity
import jakarta.persistence.Id

@Entity
class ExBrawlerEntity(
    @Id
    val id: Long,
    var name: String,
) {
    fun updateName(name: String) {
        this.name = name
    }

    fun toRetired() {
        name = "retired"
    }

    fun toLabel(): String = "[$id] $name"
}

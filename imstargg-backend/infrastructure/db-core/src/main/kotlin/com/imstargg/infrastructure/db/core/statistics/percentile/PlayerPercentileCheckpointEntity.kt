package com.imstargg.infrastructure.db.core.statistics.percentile

import com.imstargg.infrastructure.db.core.BaseTimeEntity
import jakarta.persistence.Column
import jakarta.persistence.Entity
import jakarta.persistence.Id
import jakarta.persistence.PostLoad
import jakarta.persistence.PostPersist
import jakarta.persistence.Table
import jakarta.persistence.Transient
import jakarta.persistence.Version
import org.springframework.data.domain.Persistable
import java.time.Instant

/**
 * 백분위 값 테이블에 옮겨 온 지점. 줄은 하나(`SINGLETON_ID`)다.
 * 옮길 때마다 `advance` 로 `runCount` 를 올려 지점이 그대로여도 줄이 바뀌고, `version` 으로 두 실행이 겹치면 뒤의 것이 실패한다.
 */
@Entity
@Table(name = "player_percentile_checkpoint")
class PlayerPercentileCheckpointEntity :
    BaseTimeEntity(),
    Persistable<Long> {
    @Id
    @Column(name = "player_percentile_checkpoint_id", nullable = false)
    val checkpointId: Long = SINGLETON_ID

    @Column(name = "synced_received_at")
    var syncedReceivedAt: Instant? = null
        protected set

    @Column(name = "run_count", nullable = false)
    var runCount: Long = 0
        protected set

    @Version
    @Column(name = "version", nullable = false)
    val version: Long = 0

    @Transient
    private var persisted = false

    override fun getId(): Long = checkpointId

    override fun isNew(): Boolean = !persisted

    @PostLoad
    @PostPersist
    fun markPersisted() {
        persisted = true
    }

    fun advance(syncedReceivedAt: Instant?) {
        this.syncedReceivedAt = syncedReceivedAt
        this.runCount += 1
    }

    companion object {
        const val SINGLETON_ID: Long = 1L
    }
}

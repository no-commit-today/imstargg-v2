package com.imstargg.batch.statistics.implement.percentile

import java.time.Instant

/**
 * 옮기기 한 번의 결과(요약 로그용, `docs/superpowers/specs/2026-12-03-player-percentile-design.md` 3.9).
 *
 * 구성(있는 계정 · 없는 태그 · 빈 계정 · 보유 브롤러 수)은 실제로 쓴 줄(넣은 줄 + 고친 줄)에서만 센다. 여유 안에서 다시 읽고 건너뛴 줄은 세지 않는다.
 *
 * @property readCount 읽은 스냅샷 줄 수. 여유 안에서 다시 읽은 줄도 든다.
 * @property insertedCount 값 줄이 없어 넣은 수.
 * @property updatedCount 값 줄을 고쳐 쓴 수.
 * @property skippedCount 값 줄의 받은 시각이 스냅샷보다 늦거나, 같고 덮어쓰기가 아니어서 쓰지 않은 수.
 * @property foundCount 쓴 줄 가운데 있는 계정의 수.
 * @property notFoundCount 쓴 줄 가운데 없는 태그의 수.
 * @property emptyAccountCount 쓴 줄 가운데 있는 계정이면서 빈 계정인 수.
 * @property brawlerCountSum 쓴 줄 가운데 있는 계정의 보유 브롤러 수 합. 평균은 [foundCount] 로 나눈다.
 * @property previousSyncedReceivedAt 옮기기 전의 지점. 처음이면 null.
 * @property syncedReceivedAt 옮긴 뒤의 지점. 앞 지점보다 이르지 않다. 지점도 없고 이번에 읽은 줄도 없으면 null(옮긴 줄이 없어도 앞 지점이 있으면 그 값).
 * @property elapsedMillis 걸린 시간.
 */
data class PlayerPercentileSyncResult(
    val readCount: Long,
    val insertedCount: Long,
    val updatedCount: Long,
    val skippedCount: Long,
    val foundCount: Long,
    val notFoundCount: Long,
    val emptyAccountCount: Long,
    val brawlerCountSum: Long,
    val previousSyncedReceivedAt: Instant?,
    val syncedReceivedAt: Instant?,
    val elapsedMillis: Long,
)

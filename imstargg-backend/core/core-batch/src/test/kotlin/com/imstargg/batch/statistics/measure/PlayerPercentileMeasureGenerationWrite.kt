package com.imstargg.batch.statistics.measure

/**
 * 대역 테이블에 한 세대를 쓰고 앞 세대를 지운 결과.
 *
 * @property insertedRows 새 세대로 넣은 분포 줄 수.
 * @property deletedRows ID 로 읽어 지운 앞 세대의 분포 줄 수.
 */
class PlayerPercentileMeasureGenerationWrite(
    val generationId: Long,
    val insertedRows: Int,
    val deletedRows: Int,
)

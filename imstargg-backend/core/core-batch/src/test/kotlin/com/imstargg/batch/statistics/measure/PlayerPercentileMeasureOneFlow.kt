package com.imstargg.batch.statistics.measure

import java.time.OffsetDateTime

/**
 * 한 흐름 측정의 결과 가운데 검증에 쓰는 것.
 *
 * @property readFrom 다시 세기가 읽기 시작한 받은 시각.
 * @property expectedDistributionRows 총 트로피 1 + 경쟁전 0~1 + 브롤러 수.
 * @property previousGenerationRows 쓰기 전 대역 테이블에 있던 앞 세대의 분포 줄 수.
 */
class PlayerPercentileMeasureOneFlow(
    val readFrom: OffsetDateTime,
    val readCount: Long,
    val expectedDistributionRows: Int,
    val previousGenerationRows: Int,
    val write: PlayerPercentileMeasureGenerationWrite,
)

package com.imstargg.batch.statistics.domain.patch

import com.imstargg.core.enums.CollectionEventModeType
import java.time.Duration

object PatchStatsConstants {
    /** 전투를 이만큼 읽을 때마다 저장한다. 초기값이고, 가동 뒤 재 보고 고친다. */
    const val CHECKPOINT_BATTLE_COUNT = 100_000L

    /** 상한 id 는 실행 시작에서 이만큼 앞선 때까지 저장된 원본에서 잡는다. 저장 중인 트랜잭션이 끝나기를 기다리는 여유다. */
    val BATTLE_ID_CAP_MARGIN: Duration = Duration.ofMinutes(10)

    /** 상한 id 를 찾는 전투 날짜의 폭. 수집이 받는 가장 오래된 전투의 날짜에 하루를 더했다. */
    const val BATTLE_ID_CAP_BATTLE_DAYS = CollectionEventModeType.MAX_BATTLE_AGE_DAYS + 1

    /** 재집계의 교체를 시도하는 최대 횟수. 그 사이 평소 잡이 진짜 체크포인트를 고치면 다시 읽고 다시 시도한다. */
    const val SWAP_ATTEMPT_COUNT_CAP = 5

    /** 재집계의 교체가 진짜 체크포인트의 수정 번호에 밀렸을 때 다시 시도하기 전에 쉬는 시간. 평소 잡의 저장 하나가 끝나기를 기다린다. */
    val SWAP_ATTEMPT_INTERVAL: Duration = Duration.ofSeconds(5)
}

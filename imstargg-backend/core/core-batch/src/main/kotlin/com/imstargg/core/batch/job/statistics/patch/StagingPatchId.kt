package com.imstargg.core.batch.job.statistics.patch

/**
 * 재집계가 새 값을 쌓아 두는 임시 패치 번호. 진짜 패치 id 의 음수다.
 *
 * 진짜 패치 id 는 양수뿐이라 음수 번호의 줄은 진짜 줄과 겹치지 않는다. 스키마를 바꾸지 않고 같은 통계 테이블과
 * 체크포인트 테이블에 임시 줄을 두려고 고른 규칙이다.
 */
object StagingPatchId {
    /** 진짜 패치 id(양수)의 임시 패치 번호. 양수가 아니면 [IllegalArgumentException]. */
    fun of(brawlStarsPatchId: Long): Long {
        require(brawlStarsPatchId > 0) { "임시 패치 번호는 양수 패치 id 로만 만든다. brawlStarsPatchId=$brawlStarsPatchId" }
        return -brawlStarsPatchId
    }

    fun isStaging(brawlStarsPatchId: Long): Boolean = brawlStarsPatchId < 0

    /** 임시 패치 번호면 진짜 패치 id 를, 진짜 패치 id 면 그대로 준다. */
    fun toBrawlStarsPatchId(patchId: Long): Long = if (isStaging(patchId)) -patchId else patchId
}

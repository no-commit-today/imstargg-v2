package com.imstargg.core.batch.job.statistics.patch

import org.assertj.core.api.Assertions.assertThat
import org.assertj.core.api.Assertions.assertThatThrownBy
import org.junit.jupiter.api.Test

class StagingPatchIdTest {
    @Test
    fun `임시 패치 번호는 진짜 패치 id 의 음수다`() {
        assertThat(StagingPatchId.of(2L)).isEqualTo(-2L)
    }

    @Test
    fun `양수가 아닌 id 로는 임시 패치 번호를 만들지 않는다`() {
        assertThatThrownBy { StagingPatchId.of(0L) }.isInstanceOf(IllegalArgumentException::class.java)
        assertThatThrownBy { StagingPatchId.of(-2L) }.isInstanceOf(IllegalArgumentException::class.java)
    }

    @Test
    fun `음수 번호만 임시 패치 번호다`() {
        assertThat(StagingPatchId.isStaging(-2L)).isTrue()
        assertThat(StagingPatchId.isStaging(2L)).isFalse()
    }

    @Test
    fun `임시 패치 번호는 진짜 id 로, 진짜 id 는 그대로 돌려준다`() {
        assertThat(StagingPatchId.toBrawlStarsPatchId(-2L)).isEqualTo(2L)
        assertThat(StagingPatchId.toBrawlStarsPatchId(2L)).isEqualTo(2L)
    }
}

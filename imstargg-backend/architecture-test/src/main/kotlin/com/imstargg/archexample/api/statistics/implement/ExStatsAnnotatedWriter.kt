package com.imstargg.archexample.api.statistics.implement

@Target(AnnotationTarget.FUNCTION)
annotation class ExNativeSql(
    val value: String,
    val nativeQuery: Boolean = false,
)

class ExStatsAnnotatedWriter {
    @ExNativeSql("update ex_brawler set name = ''", nativeQuery = true)
    fun reset() = Unit
}

package com.imstargg.api.config

data class FieldErrorResponse(
    val field: String?,
    val value: Any?,
    val reason: String?,
)

package com.imstargg.api.support

class CoreException : RuntimeException {
    val errorType: ErrorType

    companion object {
        private fun errorMessage(
            errorType: ErrorType,
            message: String? = null,
        ): String = "[$errorType]:${errorType.message}${message?.let { " >>> $it" } ?: ""}"
    }

    constructor(errorType: ErrorType) : super(errorMessage(errorType)) {
        this.errorType = errorType
    }

    constructor(errorType: ErrorType, message: String) : super(errorMessage(errorType, message)) {
        this.errorType = errorType
    }
}

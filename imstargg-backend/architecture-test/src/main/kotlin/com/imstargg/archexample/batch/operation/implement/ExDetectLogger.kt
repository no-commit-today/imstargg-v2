package com.imstargg.archexample.batch.operation.implement

import org.slf4j.LoggerFactory

class ExDetectLogger {
    private val log = LoggerFactory.getLogger(javaClass)

    fun write() = log.info("감지")
}

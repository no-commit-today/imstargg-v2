package com.imstargg

import org.junit.jupiter.api.Tag
import org.junit.jupiter.api.Test
import org.springframework.boot.autoconfigure.SpringBootApplication
import org.springframework.boot.test.context.SpringBootTest

@Tag("context")
@SpringBootApplication
@SpringBootTest
class CoreDbApplicationTest {
    @Test
    fun contextLoads() {
    }
}

package com.imstargg.archexample.api.operation.implement

import com.imstargg.archexample.api.brawlstars.implement.ExBrawlerHolder

class ExOperationNestedUser {
    companion object {
        fun inner(): ExBrawlerHolder.Inner = ExBrawlerHolder.Inner()

        fun lazyInner(): () -> ExBrawlerHolder.Inner = { ExBrawlerHolder.Inner() }
    }
}

package com.imstargg.api.renewal.implement

import com.imstargg.api.brawlstars.domain.BrawlStarsTag

interface RenewalMessageProducer {
    fun producePlayerRenewal(tag: BrawlStarsTag)

    fun produceClubRenewal(tag: BrawlStarsTag)
}

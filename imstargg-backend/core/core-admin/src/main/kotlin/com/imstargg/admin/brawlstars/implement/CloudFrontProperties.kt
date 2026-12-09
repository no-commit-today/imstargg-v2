package com.imstargg.admin.brawlstars.implement

import org.springframework.boot.context.properties.ConfigurationProperties

@ConfigurationProperties("app.aws.cloudfront")
data class CloudFrontProperties(
    val baseUrl: String,
) {
    fun imageUrl(storedName: String): String = "$baseUrl/$storedName"
}

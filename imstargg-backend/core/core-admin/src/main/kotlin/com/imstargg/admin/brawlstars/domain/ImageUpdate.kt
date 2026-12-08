package com.imstargg.admin.brawlstars.domain

import java.io.InputStream

data class ImageUpdate(
    val inputStream: InputStream,
    val contentType: String,
    val ext: String,
)

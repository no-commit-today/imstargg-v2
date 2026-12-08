package com.imstargg.admin.brawlstars.domain

import java.io.InputStream

data class ImageUpload(
    val inputStream: InputStream,
    val contentType: String,
    val ext: String,
)

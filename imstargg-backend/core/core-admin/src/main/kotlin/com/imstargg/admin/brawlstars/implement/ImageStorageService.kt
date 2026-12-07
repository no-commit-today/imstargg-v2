package com.imstargg.admin.brawlstars.implement

import java.io.InputStream

interface ImageStorageService {
    fun upload(
        key: String,
        inputStream: InputStream,
        contentType: String,
    )

    fun delete(key: String)
}

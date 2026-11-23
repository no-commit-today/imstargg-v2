package com.imstargg.core.admin.controller.support

import org.springframework.http.HttpStatus
import org.springframework.web.multipart.MultipartFile
import org.springframework.web.server.ResponseStatusException
import java.io.IOException
import java.nio.ByteBuffer
import java.util.zip.CRC32
import javax.imageio.ImageIO
import javax.imageio.stream.MemoryCacheImageInputStream

private val pngSignature = byteArrayOf(0x89.toByte(), 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A)
private const val IEND = 0x49454E44
private const val MAX_DECODED_PIXELS = 16_777_216L

fun MultipartFile.readPng(): ByteArray {
    val original = bytes
    if (!original.hasCompletePngChunks() || !original.hasDecodablePngImage()) {
        throw ResponseStatusException(HttpStatus.BAD_REQUEST, "원본 PNG 이미지를 올려 주세요.")
    }
    return original
}

// ImageIO는 픽셀 디코딩에 필요하지 않은 CRC와 마지막 IEND를 검사하지 않는다.
private fun ByteArray.hasCompletePngChunks(): Boolean {
    if (size < pngSignature.size || !pngSignature.indices.all { this[it] == pngSignature[it] }) return false
    val buffer = ByteBuffer.wrap(this).position(pngSignature.size)
    val crc = CRC32()
    while (buffer.remaining() >= 12) {
        val length = buffer.int
        if (length !in 0..buffer.remaining() - 8) return false
        val typeOffset = buffer.position()
        val type = buffer.int
        crc.reset()
        crc.update(this, typeOffset, 4 + length)
        buffer.position(buffer.position() + length)
        if (crc.value.toInt() != buffer.int) return false
        if (type == IEND) return length == 0 && !buffer.hasRemaining()
    }
    return false
}

private fun ByteArray.hasDecodablePngImage(): Boolean {
    val reader = ImageIO.getImageReadersByFormatName("PNG").next()
    return try {
        MemoryCacheImageInputStream(inputStream()).use { input ->
            reader.setInput(input, true, true)
            val pixels = reader.getWidth(0).toLong() * reader.getHeight(0)
            pixels in 1..MAX_DECODED_PIXELS && reader.read(0) != null
        }
    } catch (_: IOException) {
        false
    } catch (_: RuntimeException) {
        false
    } finally {
        reader.dispose()
    }
}

package com.imstargg.admin.brawlstars.implement

import com.imstargg.infrastructure.aws.s3.AwsS3Properties
import org.springframework.stereotype.Component
import software.amazon.awssdk.core.sync.RequestBody
import software.amazon.awssdk.services.s3.S3Client
import software.amazon.awssdk.services.s3.model.DeleteObjectRequest
import software.amazon.awssdk.services.s3.model.PutObjectRequest
import java.io.InputStream

@Component
class ImageStorage(
    private val s3Client: S3Client,
    private val properties: AwsS3Properties,
) {
    fun upload(
        key: String,
        inputStream: InputStream,
        contentType: String,
    ) {
        val bytes = inputStream.readAllBytes()
        val request =
            PutObjectRequest
                .builder()
                .bucket(properties.bucket)
                .key(key)
                .contentType(contentType)
                .build()
        s3Client.putObject(request, RequestBody.fromBytes(bytes))
    }

    fun delete(key: String) {
        val request =
            DeleteObjectRequest
                .builder()
                .bucket(properties.bucket)
                .key(key)
                .build()
        s3Client.deleteObject(request)
    }
}

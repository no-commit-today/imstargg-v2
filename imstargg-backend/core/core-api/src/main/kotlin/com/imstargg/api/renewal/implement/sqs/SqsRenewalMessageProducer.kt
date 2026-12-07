package com.imstargg.api.renewal.implement.sqs

import com.imstargg.api.brawlstars.domain.BrawlStarsTag
import com.imstargg.api.renewal.implement.RenewalMessageProducer
import com.imstargg.infrastructure.aws.sqs.RenewalSqsProperties
import com.imstargg.infrastructure.aws.sqs.message.ClubRenewalMessage
import com.imstargg.infrastructure.aws.sqs.message.PlayerRenewalMessage
import io.awspring.cloud.sqs.operations.SqsTemplate
import io.github.oshai.kotlinlogging.KotlinLogging
import org.springframework.stereotype.Component

private val log = KotlinLogging.logger {}

@Component
class SqsRenewalMessageProducer(
    private val sqsTemplate: SqsTemplate,
    private val renewalSqsProperties: RenewalSqsProperties,
) : RenewalMessageProducer {
    override fun producePlayerRenewal(tag: BrawlStarsTag) {
        sqsTemplate.send { it.queue(renewalSqsProperties.playerQueueName).payload(PlayerRenewalMessage(tag.value)) }
        log.debug { "[SQS] PlayerRenewalMessage 발행 tag=${tag.value}" }
    }

    override fun produceClubRenewal(tag: BrawlStarsTag) {
        sqsTemplate.send { it.queue(renewalSqsProperties.clubQueueName).payload(ClubRenewalMessage(tag.value)) }
        log.debug { "[SQS] ClubRenewalMessage 발행 tag=${tag.value}" }
    }
}

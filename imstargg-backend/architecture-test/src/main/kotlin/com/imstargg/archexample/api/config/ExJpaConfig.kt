package com.imstargg.archexample.api.config

import jakarta.persistence.EntityManager

class ExJpaConfig(
    private val entityManager: EntityManager,
)

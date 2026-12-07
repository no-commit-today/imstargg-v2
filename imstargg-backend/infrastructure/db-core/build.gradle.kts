plugins {
    id("com.google.devtools.ksp")
}

allOpen {
    annotation("jakarta.persistence.Entity")
    annotation("jakarta.persistence.MappedSuperclass")
    annotation("jakarta.persistence.Embeddable")
}

dependencies {
    implementation(project(":core:core-enum"))
    implementation(project(":support:logging"))
    implementation(project(":support:datetime"))

    // JPA
    api("org.springframework.boot:spring-boot-starter-data-jpa")
    api("io.github.openfeign.querydsl:querydsl-jpa:${property("querydslVersion")}")
    api("io.github.openfeign.querydsl:querydsl-sql:${property("querydslVersion")}")
    api("io.github.openfeign.querydsl:querydsl-sql-json:${property("querydslVersion")}")
    ksp("io.github.openfeign.querydsl:querydsl-ksp-codegen:${property("querydslVersion")}")

    // DB
    runtimeOnly("org.postgresql:postgresql")

    // Test Fixtures
    testFixturesImplementation(project(":core:core-enum"))
    testFixturesRuntimeOnly("com.h2database:h2")
    testFixturesImplementation("org.springframework.boot:spring-boot-starter-test")
    testFixturesImplementation("org.springframework.boot:spring-boot-jpa-test")
    testFixturesImplementation("org.springframework.boot:spring-boot-data-jpa-test")

    // Test
    testImplementation("org.springframework.boot:spring-boot-data-jpa-test")
}

version = "${property("coreWorkerVersion")}"

springBoot {
    buildInfo()
}

tasks.getByName("bootJar") {
    enabled = true
}

dependencies {
    implementation(project(":core:core-enum"))
    implementation(project(":client:brawlstars-client"))
    implementation(project(":infrastructure:db-core"))
    implementation(project(":infrastructure:redis-core"))
    implementation(project(":infrastructure:aws-sqs"))
    implementation(project(":support:logging"))
    implementation(project(":support:datetime"))
    implementation(project(":support:monitoring"))

    implementation("org.springframework.boot:spring-boot-starter")

    // Test
    testImplementation("io.github.resilience4j:resilience4j-ratelimiter:${property("resilience4jVersion")}")
    testImplementation(testFixtures(project(":infrastructure:db-core")))
}

version = "${property("coreBatchVersion")}"

tasks.getByName("bootJar") {
    enabled = true
}

dependencies {
    implementation(project(":core:core-enum"))
    implementation(project(":support:logging"))
    implementation(project(":support:datetime"))
    implementation(project(":infrastructure:db-core"))
    implementation(project(":client:brawlstars-client"))

    implementation("org.springframework.boot:spring-boot-starter-batch")
    implementation("org.springframework.boot:spring-boot-restclient")
    implementation("org.springframework:spring-web")
    implementation("org.yaml:snakeyaml")

    // Test
    testImplementation("org.springframework.batch:spring-batch-test")
    testImplementation(project(":support:http-client"))
    testImplementation(testFixtures(project(":infrastructure:db-core")))
}

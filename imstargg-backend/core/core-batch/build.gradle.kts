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

// develop 테스트(백분위 측정 등)는 운영 배치 파드와 같은 JVM 으로 돈다.
// 파드의 메모리 한도 2Gi 의 25% 가 최대 힙이고 SerialGC 다. CPU 한도 1000m 이라 JVM 은 코어 하나를 본다.
tasks.named<Test>("developTest") {
    maxHeapSize = "512m"
    jvmArgs("-XX:+UseSerialGC", "-XX:ActiveProcessorCount=1")
}

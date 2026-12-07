dependencyManagement {
    imports {
        mavenBom("org.springframework.modulith:spring-modulith-bom:${property("springModulithVersion")}")
    }
}

dependencies {
    // 예제 코드(src/main)가 JPA·QueryDSL·JDBC 타입을 쓴다
    implementation(project(":infrastructure:db-core"))

    // 네 앱을 한 테스트 클래스패스에 싣는다
    testImplementation(project(":core:core-api"))
    testImplementation(project(":core:core-admin"))
    testImplementation(project(":core:core-worker"))
    testImplementation(project(":core:core-batch"))

    testImplementation("org.springframework.modulith:spring-modulith-core")
    testImplementation("com.lemonappdev:konsist:${property("konsistVersion")}")
}

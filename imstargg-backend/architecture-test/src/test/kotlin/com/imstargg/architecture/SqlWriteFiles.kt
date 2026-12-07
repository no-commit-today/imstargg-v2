package com.imstargg.architecture

import com.lemonappdev.konsist.api.declaration.KoFileDeclaration

/**
 * 파일이 QueryDSL 쓰기나 문자열 SQL 을 쓰는지를 소스로 판정한다. 호출 대상이 아니라 파일 단위이므로 `target` 은 빈 문자열이다.
 *
 * - `QUERYDSL_WRITE`: `JPAUpdateClause`·`JPADeleteClause`·`SQLUpdateClause`·`SQLDeleteClause`·`SQLInsertClause` 를 import 하거나,
 *   `JPAQueryFactory`·`SQLQueryFactory` 를 import 하고 본문에 `.update(`·`.delete(`·`.insert(` 가 있다
 * - `STRING_SQL`: `org.springframework.jdbc` 의 타입을 import 하거나, `createNativeQuery(`·`prepareStatement(` 를 부르거나,
 *   `nativeQuery = true` 를 적는다
 *
 * @param sourceRoots Konsist 가 읽을 파일을 고르는 경로 조각(예: `/architecture-test/src/main/kotlin/`)
 */
fun sqlWriteFiles(sourceRoots: List<String>): Set<Violation> =
    readSourceFiles(sourceRoots)
        .flatMap { file ->
            val source = "${file.packagee!!.name.replace('.', '/')}/${file.nameWithExtension}"
            sqlWriteRulesOf(file).map { Violation(it, source, "") }
        }.toSet()

private val QUERYDSL_CLAUSES =
    setOf("JPAUpdateClause", "JPADeleteClause", "SQLUpdateClause", "SQLDeleteClause", "SQLInsertClause")
private val QUERYDSL_FACTORIES = setOf("JPAQueryFactory", "SQLQueryFactory")
private val QUERYDSL_WRITE_CALLS = listOf(".update(", ".delete(", ".insert(")
private val STRING_SQL_TEXTS = listOf("createNativeQuery(", "prepareStatement(")
private val NATIVE_QUERY_TRUE = Regex("""nativeQuery\s*=\s*true""")

private fun sqlWriteRulesOf(file: KoFileDeclaration): List<String> {
    val importedTypes = file.imports.map { it.name.substringAfterLast('.') }.toSet()
    val body = file.text
    return buildList {
        val usesClause = importedTypes.any { it in QUERYDSL_CLAUSES }
        val usesFactoryWrite =
            importedTypes.any { it in QUERYDSL_FACTORIES } && QUERYDSL_WRITE_CALLS.any { it in body }
        if (usesClause || usesFactoryWrite) add("QUERYDSL_WRITE")

        val importsJdbc = file.imports.any { it.name.startsWith("org.springframework.jdbc") }
        if (importsJdbc || STRING_SQL_TEXTS.any { it in body } || NATIVE_QUERY_TRUE.containsMatchIn(body)) {
            add("STRING_SQL")
        }
    }
}

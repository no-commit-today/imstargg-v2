package com.imstargg.architecture

/**
 * 앱 루트의 파일이 그 앱의 패키지에 있는지 본다(`docs/superpowers/specs/2026-11-13-domain-centric-structure-design.md` §2.1·§2.2). 앱 안의 자리는 [sourceRuleViolations] 가 본다.
 *
 * 앱 루트([app])의 파일 [files](경로, 패키지)가 다음 둘 가운데 하나가 아니면 그 경로를 돌려준다.
 * - 패키지가 [basePackage] 이고 파일 이름이 `Application.kt` 로 끝난다.
 * - 패키지가 `"$basePackage.{app}"` 이거나 그 하위다.
 */
internal fun misplacedAppFiles(
    basePackage: String,
    app: String,
    files: List<Pair<String, String?>>,
): List<String> =
    files
        .filterNot { (path, packageName) ->
            packageName == "$basePackage.$app" ||
                packageName?.startsWith("$basePackage.$app.") == true ||
                (packageName == basePackage && path.endsWith("Application.kt"))
        }.map { it.first }

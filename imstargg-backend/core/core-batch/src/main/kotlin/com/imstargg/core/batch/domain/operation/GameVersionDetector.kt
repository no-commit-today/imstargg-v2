package com.imstargg.core.batch.domain.operation

/**
 * 커밋의 최상위 폴더를 부모의 것과 견줘 새로 생긴 게임 버전 폴더를 찾는다.
 *
 * 게임 버전 폴더는 이름이 숫자 마디를 점으로 이은 꼴(`70.648`, `62.250.0`)이다. 중국판 폴더(`CN-…`)와
 * `.github` 같은 폴더는 아니다. 결과는 숫자 마디 순이다(`71.9` 가 `71.10` 보다 먼저).
 */
object GameVersionDetector {
    private val GAME_VERSION_FOLDER = Regex("""^\d+(\.\d+)+$""")

    private val VERSION_ORDER =
        Comparator<List<Long>> { left, right ->
            left
                .zip(right)
                .map { (l, r) -> l.compareTo(r) }
                .firstOrNull { it != 0 }
                ?: left.size.compareTo(right.size)
        }

    fun detect(
        folderNames: Set<String>,
        parentFolderNames: Set<String>,
    ): List<String> =
        (folderNames - parentFolderNames)
            .filter { GAME_VERSION_FOLDER.matches(it) }
            .sortedWith(compareBy(VERSION_ORDER) { name -> name.split('.').map { it.toLong() } })
}

package com.imstargg.architecture

data class PinnedDiff(
    val added: Set<Violation>,
    val vanished: Set<Violation>,
) {
    val isSame: Boolean get() = added.isEmpty() && vanished.isEmpty()
}

fun comparePinned(
    found: Set<Violation>,
    pinned: Set<Violation>,
) = PinnedDiff(added = found - pinned, vanished = pinned - found)

fun assertPinned(
    found: Set<Violation>,
    pinned: Set<Violation>,
) {
    val diff = comparePinned(found, pinned)
    if (diff.isSame) return
    throw AssertionError(
        "고정 목록과 다르다.\n" +
            describe("added(목록에 없는 새 위반)", diff.added) + "\n" +
            describe("vanished(목록에 있는데 사라진 항목)", diff.vanished),
    )
}

/** 제목에 개수를 붙이고, 위반을 (규칙, 출발 파일, 대상) 순으로 정렬해 한 줄에 하나씩 적는다. */
private fun describe(
    title: String,
    violations: Set<Violation>,
): String =
    violations
        .sortedWith(compareBy({ it.rule }, { it.source }, { it.target }))
        .joinToString(separator = "\n", prefix = "$title ${violations.size}건:" + if (violations.isEmpty()) "" else "\n") {
            "  ${it.rule} ${it.source} -> ${it.target}"
        }

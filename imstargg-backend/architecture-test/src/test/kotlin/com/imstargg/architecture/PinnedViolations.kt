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
        "고정 목록과 다르다.\nadded(목록에 없는 새 위반): ${diff.added}\nvanished(목록에 있는데 사라진 항목): ${diff.vanished}",
    )
}

package com.imstargg.client.brawlstars.response

import com.fasterxml.jackson.annotation.JsonSetter
import com.fasterxml.jackson.annotation.Nulls

data class ClubResponse(
    val tag: String,
    val name: String,
    /** 설명이 없는 클럽은 값이 빠지거나 null 로 올 수 있어, 둘 다 빈 문자열로 읽는다. */
    @param:JsonSetter(nulls = Nulls.SKIP)
    val description: String = "",
    val type: String,
    val badgeId: Long,
    val requiredTrophies: Int,
    val trophies: Int,
    val members: List<ClubMemberResponse>,
    val isFamilyFriendly: Boolean = false,
)

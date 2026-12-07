package com.imstargg.api.brawlstars.controller

import com.imstargg.CoreApiContextTest
import com.imstargg.api.brawlstars.application.BattleEventService
import com.imstargg.api.brawlstars.application.collection.CollectionEventModeService
import com.imstargg.api.brawlstars.domain.BrawlStarsId
import com.imstargg.api.brawlstars.domain.Messages
import com.imstargg.api.brawlstars.domain.collection.CollectionEventModeTypes
import com.imstargg.api.brawlstars.domain.event.BattleEvent
import com.imstargg.api.brawlstars.domain.event.BattleEventMode
import com.imstargg.api.brawlstars.domain.event.RotationBattleEvent
import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import com.imstargg.core.enums.CollectionEventModeType.RESULT_3VS3
import com.ninjasquad.springmockk.MockkBean
import io.mockk.every
import io.mockk.verify
import org.hamcrest.Matchers.containsString
import org.hamcrest.Matchers.not
import org.junit.jupiter.api.BeforeEach
import org.junit.jupiter.api.Test
import org.springframework.beans.factory.annotation.Autowired
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc
import org.springframework.test.web.servlet.MockMvc
import org.springframework.test.web.servlet.get
import java.time.Instant

@AutoConfigureMockMvc
class BattleEventControllerTest(
    @Autowired private val mockMvc: MockMvc,
) : CoreApiContextTest() {
    @MockkBean(relaxed = true)
    private lateinit var battleEventService: BattleEventService

    @MockkBean(relaxed = true)
    private lateinit var collectionEventModeService: CollectionEventModeService

    @BeforeEach
    fun setUp() {
        every { collectionEventModeService.getTypes() } returns
            CollectionEventModeTypes(mapOf(BrawlStarsId(20L) to RESULT_3VS3))
    }

    @Test
    fun `미지원 모드 이벤트는 resultType null 을 내보내고 color 를 내보내지 않는다`() {
        // given
        every { battleEventService.get(any()) } returns
            BattleEvent(
                id = BrawlStarsId(15_000_001L),
                mode =
                    BattleEventMode(
                        id = BrawlStarsId(25L),
                        name = Messages.newDefault("Wipeout"),
                        iconImageUrl = null,
                    ),
                mapName = Messages.newDefault("Hard Rock Mine"),
                brawlStarsMapName = "Hard Rock Mine",
                mapImageUrl = null,
            )

        // when // then
        mockMvc
            .get("/v1/events/{id}", 15_000_001L)
            .andExpect {
                status { isOk() }
                content {
                    string(containsString("\"resultType\":null"))
                    string(containsString("\"mapImageUrl\":null"))
                    string(not(containsString("\"color\"")))
                }
            }
    }

    @Test
    fun `이벤트 응답은 이름 메시지가 없어도 원본 맵 이름을 낸다`() {
        // given
        every { battleEventService.get(any()) } returns
            BattleEvent(
                id = BrawlStarsId(15_000_003L),
                mode = null,
                mapName = Messages(emptyMap()),
                brawlStarsMapName = "Hard Rock Mine",
                mapImageUrl = null,
            )

        // when // then
        mockMvc
            .get("/v1/events/{id}", 15_000_003L)
            .andExpect {
                status { isOk() }
                jsonPath("$.mapName") { isMap() }
                jsonPath("$.mapName") { isEmpty() }
                jsonPath("$.brawlStarsMapName") { value("Hard Rock Mine") }
            }
    }

    @Test
    fun `수집 모드 이벤트는 로테이션 응답에도 resultType 을 낸다`() {
        // given
        every { battleEventService.getCurrentRotationEvents() } returns
            listOf(
                RotationBattleEvent(
                    event =
                        BattleEvent(
                            id = BrawlStarsId(15_000_002L),
                            mode =
                                BattleEventMode(
                                    id = BrawlStarsId(20L),
                                    name = Messages.newDefault("Brawl Ball"),
                                    iconImageUrl = null,
                                ),
                            mapName = Messages.newDefault("Super Beach"),
                            brawlStarsMapName = "Super Beach",
                            mapImageUrl = "https://cdn.example.com/event/map/super-beach.webp",
                        ),
                    startTime = Instant.parse("2025-08-01T00:00:00Z"),
                    endTime = Instant.parse("2025-08-02T00:00:00Z"),
                ),
            )

        // when // then
        mockMvc
            .get("/v1/events/rotation")
            .andExpect {
                status { isOk() }
                jsonPath("$.content[0].event.mapImageUrl") { value("https://cdn.example.com/event/map/super-beach.webp") }
                content {
                    string(containsString("\"resultType\":\"RESULT\""))
                }
            }
    }

    @Test
    fun `경쟁전 맵 풀은 이벤트 단건 조회가 아니라 ranked 경로로 매칭된다`() {
        every { battleEventService.getRankedEvents(null) } returns emptyList()

        mockMvc
            .get("/v1/events/ranked")
            .andExpect {
                status { isOk() }
                jsonPath("$.content") { isArray() }
            }
        verify(exactly = 0) { battleEventService.get(any()) }
    }

    @Test
    fun `경쟁전 맵 풀은 seasonId 로 지난 시즌을 조회한다`() {
        every { battleEventService.getRankedEvents(31) } returns emptyList()

        mockMvc
            .get("/v1/events/ranked?seasonId=31")
            .andExpect {
                status { isOk() }
                jsonPath("$.content") { isArray() }
            }
        verify { battleEventService.getRankedEvents(31) }
    }

    @Test
    fun `경쟁전 맵 풀은 범위 밖 seasonId 면 400 이다`() {
        every { battleEventService.getRankedEvents(30) } throws
            CoreException(ErrorType.INVALID_REQUEST, "seasonId=30")

        mockMvc
            .get("/v1/events/ranked?seasonId=30")
            .andExpect {
                status { isBadRequest() }
                jsonPath("$.errorType") { value("INVALID_REQUEST") }
            }
    }
}

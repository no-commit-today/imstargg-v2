package com.imstargg.batch.operation.implement.blog

import com.imstargg.infrastructure.db.core.operation.news.BrawlStarsNewsArticleLinkEmbeddable
import org.springframework.stereotype.Component
import org.springframework.web.client.RestClient
import tools.jackson.databind.JsonNode
import tools.jackson.databind.json.JsonMapper
import java.time.Instant
import java.time.OffsetDateTime
import java.time.format.DateTimeParseException

/**
 * 브롤스타즈 공식 블로그를 읽는 클라이언트.
 *
 * 블로그는 Next.js 페이지라 HTML 안의 `__NEXT_DATA__` JSON 에 목록과 본문이 들어 있다.
 * 페이지가 기대한 모양이 아니면 [BrawlStarsBlogPageException] 이다.
 * 200 이 아닌 응답은 [RestClient] 가 던지는 예외를 그대로 둔다.
 *
 * 2026-11 에 블로그가 `/en/games/brawlstars/blog/` 에서 `/brawlstars/en/blog/` 로 옮겨 갔다.
 * 옛 주소는 새 주소로 302 되지만 목록 쪽은 한 쪽씩 밀려 넘어가므로(옛 2쪽 → 새 1쪽) 새 주소를 직접 읽는다.
 *
 * `RestClient` 는 주입받은 빌더로 이 클래스 안에서 만든다. 빈으로 등록하면
 * core-api 호출용 `RestClient` 와 주입이 겹친다.
 */
@Component
class BrawlStarsBlogClient(
    restClientBuilder: RestClient.Builder,
) {
    private val restClient: RestClient = restClientBuilder.build()
    private val jsonMapper: JsonMapper = JsonMapper.builder().build()

    /**
     * 목록의 [page] 쪽(1부터)을 읽는다. 제목은 앞뒤 공백을 뗀다.
     *
     * 받은 쪽의 `currentPage` 가 요청한 쪽과 다르면 예외다. 다른 쪽으로 넘어가도 목록 모양은 같아서
     * 이 확인이 없으면 같은 쪽을 두 번 읽고 넘어간다.
     */
    fun getArticleSummaries(page: Int): List<BrawlStarsBlogArticleSummary> {
        val url = if (page <= 1) BLOG_URL else "${BLOG_URL}page/$page/"
        val pageProps = readNextData(url).path("props").path("pageProps")
        val currentPage = pageProps.path("currentPage").asInt(0)
        if (currentPage != page.coerceAtLeast(1)) {
            throw BrawlStarsBlogPageException("요청한 쪽이 아니다 - $url, currentPage: $currentPage")
        }
        val articles = pageProps.path("articles")
        if (!articles.isArray || articles.isEmpty) {
            throw BrawlStarsBlogPageException("목록에 글이 없다 - $url")
        }
        return articles
            .iterator()
            .asSequence()
            .map { toSummary(it, url) }
            .toList()
    }

    /**
     * 글 페이지의 `bodyCollection` 을 JSON 문자열 그대로 돌려준다.
     *
     * 없는 글도 `__NEXT_DATA__` 가 있는 페이지로 응답하므로 `page` 값이 글 경로인지 본다.
     * 사이트를 옮기면 앞부분이 바뀌므로(`/en/games/brawlstars/blog/…` → `/brawlstars/[locale]/blog/…`) 끝부분만 본다.
     */
    fun getRawBody(link: BrawlStarsNewsArticleLinkEmbeddable): String {
        val url = link.linkUrl + "/"
        val nextData = readNextData(url)
        val pageName = nextData.path("page").asString("")
        if (!pageName.endsWith(ARTICLE_PAGE_SUFFIX)) {
            throw BrawlStarsBlogPageException("글 페이지가 아니다 - $url, page: $pageName")
        }
        val bodyCollection = nextData.path("props").path("pageProps").path("bodyCollection")
        if (!bodyCollection.isArray || bodyCollection.isEmpty) {
            throw BrawlStarsBlogPageException("글 본문이 없다 - $url")
        }
        return jsonMapper.writeValueAsString(bodyCollection)
    }

    private fun toSummary(
        article: JsonNode,
        url: String,
    ): BrawlStarsBlogArticleSummary {
        val title = article.path("title").asString("").trim()
        val linkUrl = article.path("linkUrl").asString("")
        val publishDate = article.path("publishDate").asString("")
        if (title.isEmpty() || linkUrl.isEmpty()) {
            throw BrawlStarsBlogPageException("목록의 글에 제목이나 주소가 없다 - $url, linkUrl: $linkUrl")
        }
        val publishedAt =
            parseInstant(publishDate)
                ?: throw BrawlStarsBlogPageException("목록의 글에 게시일이 없거나 해석되지 않는다 - $url, linkUrl: $linkUrl, publishDate: $publishDate")
        return BrawlStarsBlogArticleSummary(
            title = title,
            link = BrawlStarsNewsArticleLinkEmbeddable.of(toCurrentPath(linkUrl)),
            publishedAt = publishedAt,
        )
    }

    /**
     * 글 경로를 지금 주소로 맞춘다.
     *
     * 목록은 사이트를 옮긴 뒤에도 옛 경로(`/en/games/brawlstars/blog/…`)를 준다. 그대로 저장하면 목록이 나중에
     * 새 경로를 줄 때 모든 글의 주소가 달라져 글마다 새 판과 알림이 생긴다. 어느 쪽이 와도 같은 링크가 되게 새 경로로 바꾼다.
     */
    private fun toCurrentPath(path: String): String =
        if (path.startsWith(OLD_BLOG_PATH)) BLOG_PATH + path.removePrefix(OLD_BLOG_PATH) else path

    private fun parseInstant(value: String): Instant? =
        try {
            OffsetDateTime.parse(value).toInstant()
        } catch (_: DateTimeParseException) {
            null
        }

    private fun readNextData(url: String): JsonNode {
        // 응답에 문자 인코딩 표시가 없을 수 있어 바이트로 받아 UTF-8 로 직접 해석한다.
        val bytes =
            restClient
                .get()
                .uri(url)
                .retrieve()
                .body(ByteArray::class.java)
                ?: throw BrawlStarsBlogPageException("응답 본문이 없다 - $url")
        val html = String(bytes, Charsets.UTF_8)
        val json =
            NEXT_DATA_PATTERN.find(html)?.groupValues?.get(1)
                ?: throw BrawlStarsBlogPageException("__NEXT_DATA__ 가 없다 - $url")
        return try {
            jsonMapper.readTree(json)
        } catch (ex: Exception) {
            throw BrawlStarsBlogPageException("__NEXT_DATA__ 를 JSON 으로 읽지 못했다 - $url, ${ex.message}")
        }
    }

    companion object {
        private const val BLOG_PATH = "/brawlstars/en/blog/"
        private const val OLD_BLOG_PATH = "/en/games/brawlstars/blog/"
        private const val BLOG_URL = BrawlStarsNewsArticleLinkEmbeddable.SITE_URL + BLOG_PATH
        private const val ARTICLE_PAGE_SUFFIX = "/blog/[category]/[title]"
        private val NEXT_DATA_PATTERN =
            Regex("""<script id="__NEXT_DATA__"[^>]*>(.*?)</script>""", RegexOption.DOT_MATCHES_ALL)
    }
}

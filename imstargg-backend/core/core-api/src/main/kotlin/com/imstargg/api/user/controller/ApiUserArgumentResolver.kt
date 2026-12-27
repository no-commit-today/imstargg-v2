package com.imstargg.api.user.controller

import com.imstargg.api.support.ApiUser
import com.imstargg.api.support.CoreException
import com.imstargg.api.support.ErrorType
import com.imstargg.api.user.application.UserService
import jakarta.servlet.http.HttpServletRequest
import org.springframework.core.MethodParameter
import org.springframework.stereotype.Component
import org.springframework.web.bind.support.WebDataBinderFactory
import org.springframework.web.context.request.NativeWebRequest
import org.springframework.web.method.support.HandlerMethodArgumentResolver
import org.springframework.web.method.support.ModelAndViewContainer

/** 세션 쿠키로 [ApiUser] 를 찾는다. 로그인으로 볼 수 없으면 까닭을 가리지 않고 [ErrorType.AUTHENTICATION_REQUIRED] 다 */
@Component
class ApiUserArgumentResolver(
    private val userService: UserService,
) : HandlerMethodArgumentResolver {
    override fun supportsParameter(parameter: MethodParameter): Boolean = parameter.parameterType == ApiUser::class.java

    override fun resolveArgument(
        parameter: MethodParameter,
        mavContainer: ModelAndViewContainer?,
        webRequest: NativeWebRequest,
        binderFactory: WebDataBinderFactory?,
    ): ApiUser {
        val token = UserSessionCookie.read(webRequest.nativeRequest as HttpServletRequest)
        val userId = token?.let { userService.findUserId(it) } ?: throw CoreException(ErrorType.AUTHENTICATION_REQUIRED)
        return ApiUser(userId)
    }
}

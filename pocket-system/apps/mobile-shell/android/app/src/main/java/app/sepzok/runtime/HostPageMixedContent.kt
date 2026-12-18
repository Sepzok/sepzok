package app.sepzok.runtime

/** https 宿主页是否允许访问局域网 http。商店包关闭明文，完整包打开。 */
enum class HostPageMixedContentMode {
    ALLOW,
    BLOCK,
}

object HostPageMixedContent {
    fun mode(cleartextHttp: Boolean): HostPageMixedContentMode =
        if (cleartextHttp) HostPageMixedContentMode.ALLOW else HostPageMixedContentMode.BLOCK
}

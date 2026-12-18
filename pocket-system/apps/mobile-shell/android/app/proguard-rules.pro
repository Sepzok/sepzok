# The SPA invokes these entry points by name through WebView.
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

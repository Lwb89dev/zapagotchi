package com.example.zapagotchi

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Color
import android.view.View
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import io.flutter.plugin.common.BinaryMessenger
import io.flutter.plugin.common.MethodChannel
import io.flutter.plugin.common.StandardMessageCodec
import io.flutter.plugin.platform.PlatformView
import io.flutter.plugin.platform.PlatformViewFactory
import java.io.ByteArrayInputStream
import org.json.JSONObject
import org.json.JSONTokener

internal class HabitatViewFactory(private val messenger: BinaryMessenger) :
    PlatformViewFactory(StandardMessageCodec.INSTANCE) {
    override fun create(context: Context, viewId: Int, args: Any?): PlatformView =
        HabitatView(context, MethodChannel(messenger, "zapagotchi/habitat/$viewId"), args)
}

@SuppressLint("SetJavaScriptEnabled")
private class HabitatView(
    context: Context,
    private val channel: MethodChannel,
    initial: Any?,
) : PlatformView {
    private val web = WebView(context)
    private var ready = false
    private var config = encode(initial)

    private companion object {
        const val HOST = "habitat.zapagotchi.invalid"
        const val PAGE = "https://$HOST/index.html"
        val files = setOf(
            "index.html", "scene.css", "scene.js", "catalog.js", "navigation.js",
            "paint.js", "landscape.js", "props.js", "motion.js", "ostrich.js",
            "simulation.js", "effects.js", "camera.js", "hd2d.js", "lightfield.js",
        )

        fun encode(arguments: Any?): String =
            JSONObject(arguments as? Map<*, *> ?: emptyMap<String, Any>()).toString()
    }

    init {
        web.setBackgroundColor(Color.rgb(61, 42, 94))
        web.isFocusable = false
        web.importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
        web.isVerticalScrollBarEnabled = false
        web.isHorizontalScrollBarEnabled = false
        web.overScrollMode = View.OVER_SCROLL_NEVER

        web.settings.apply {
            javaScriptEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            domStorageEnabled = false
            setSupportZoom(false)
        }

        val assets = context.assets
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
                true

            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
                val url = request.url
                val name = url.path?.removePrefix("/")
                if (url.scheme == "https" && url.host == HOST && url.port == -1 && name in files) {
                    val mime = when (name) {
                        "index.html" -> "text/html"
                        "scene.css" -> "text/css"
                        else -> "text/javascript"
                    }
                    return WebResourceResponse(mime, "UTF-8", assets.open("scene/$name"))
                }
                return WebResourceResponse("text/plain", "UTF-8", 404, "Not Found",
                    emptyMap(), ByteArrayInputStream(byteArrayOf()))
            }

            override fun onPageFinished(view: WebView, url: String) {
                if (url != PAGE) return
                ready = true
                applyConfig()
            }
        }

        channel.setMethodCallHandler { call, result ->
            when (call.method) {
                "configure" -> {
                    config = encode(call.arguments)
                    applyConfig()
                    result.success(null)
                }
                "tap" -> {
                    val x = call.argument<Double>("x")
                    val y = call.argument<Double>("y")
                    val held = call.argument<Boolean>("long") == true
                    if (!ready || x == null || y == null ||
                        !x.isFinite() || !y.isFinite() || x !in 0.0..1.0 || y !in 0.0..1.0) {
                        result.success(null)
                    } else {
                        web.evaluateJavascript("window.zapagotchi?.tap($x,$y,$held)") { reply ->
                            result.success(JSONTokener(reply ?: "null").nextValue() as? String)
                        }
                    }
                }
                else -> result.notImplemented()
            }
        }
        web.loadUrl(PAGE)
    }

    private fun applyConfig() {
        if (ready) web.evaluateJavascript("window.zapagotchi?.configure($config)", null)
    }

    override fun getView(): View = web

    override fun dispose() {
        ready = false
        channel.setMethodCallHandler(null)
        web.stopLoading()
        web.destroy()
    }
}

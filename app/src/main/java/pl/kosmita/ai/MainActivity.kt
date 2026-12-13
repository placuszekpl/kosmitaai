package pl.kosmita.ai

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.viewinterop.AndroidView

private const val KOSMITA_URL = "https://kosmitaai.vercel.app/"

class MainActivity : ComponentActivity() {
    private var kosmitaWebView: WebView? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE)
        window.statusBarColor = Color.rgb(17, 16, 25)
        window.navigationBarColor = Color.rgb(17, 16, 25)
        window.decorView.setBackgroundColor(Color.rgb(17, 16, 25))

        setContent {
            KosmitaWebScreen { view -> kosmitaWebView = view }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val view = kosmitaWebView
                if (view?.canGoBack() == true) view.goBack() else finish()
            }
        })
    }

    override fun onDestroy() {
        kosmitaWebView?.apply {
            stopLoading()
            webChromeClient = null
            webViewClient = WebViewClient()
            destroy()
        }
        kosmitaWebView = null
        super.onDestroy()
    }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun KosmitaWebScreen(onWebViewCreated: (WebView) -> Unit) {
    AndroidView(
        modifier = Modifier.fillMaxSize(),
        factory = { context ->
            WebView(context).apply {
                setBackgroundColor(Color.rgb(17, 16, 25))
                setLayerType(View.LAYER_TYPE_SOFTWARE, null)
                isVerticalScrollBarEnabled = false
                isFocusable = true
                isFocusableInTouchMode = true

                settings.javaScriptEnabled = true
                settings.domStorageEnabled = true
                settings.databaseEnabled = true
                settings.loadsImagesAutomatically = true
                settings.javaScriptCanOpenWindowsAutomatically = true
                settings.setSupportMultipleWindows(false)
                settings.allowFileAccess = false
                settings.allowContentAccess = false
                settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
                settings.cacheMode = android.webkit.WebSettings.LOAD_NO_CACHE

                CookieManager.getInstance().setAcceptCookie(true)
                CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)

                webChromeClient = WebChromeClient()
                webViewClient = object : WebViewClient() {
                    private fun showLoadError(message: String) {
                        val safeMessage = message
                            .replace("&", "&amp;")
                            .replace("<", "&lt;")
                            .replace(">", "&gt;")
                        val html = """
                            <!doctype html><html lang="pl"><meta name="viewport" content="width=device-width, initial-scale=1">
                            <body style="margin:0;background:#111019;color:#f4f0fa;font:16px system-ui;min-height:100vh;display:grid;place-items:center;text-align:center">
                              <main style="padding:28px;max-width:440px">
                                <div style="font-size:38px;color:#c5a5ff">✦</div>
                                <h2 style="margin:12px 0">Nie udało się otworzyć KosmitaAI</h2>
                                <p style="color:#aaa2b5">Połączenie z witryną nie powiodło się. Sprawdź internet i spróbuj ponownie.</p>
                                <p style="font-size:12px;color:#777184">$safeMessage</p>
                                <button onclick="location.href='$KOSMITA_URL'" style="margin-top:12px;padding:13px 22px;border:0;border-radius:10px;background:#8957e5;color:white;font-size:15px">Spróbuj ponownie</button>
                              </main>
                            </body></html>
                        """.trimIndent()
                        loadDataWithBaseURL(KOSMITA_URL, html, "text/html", "UTF-8", null)
                    }

                    override fun onReceivedError(
                        view: WebView,
                        request: WebResourceRequest,
                        error: WebResourceError
                    ) {
                        super.onReceivedError(view, request, error)
                        if (request.isForMainFrame) {
                            showLoadError(error.description?.toString() ?: "Błąd połączenia")
                        }
                    }

                    override fun onReceivedHttpError(
                        view: WebView,
                        request: WebResourceRequest,
                        errorResponse: android.webkit.WebResourceResponse
                    ) {
                        super.onReceivedHttpError(view, request, errorResponse)
                        if (request.isForMainFrame && errorResponse.statusCode >= 400) {
                            showLoadError("Błąd strony: HTTP ${errorResponse.statusCode}")
                        }
                    }

                    override fun onPageFinished(view: WebView, url: String) {
                        super.onPageFinished(view, url)
                        if (url.startsWith(KOSMITA_URL)) {
                            view.evaluateJavascript(
                                "(function(){return !document.body || document.body.innerText.trim().length === 0})()"
                            ) { result ->
                                if (result == "true") {
                                    showLoadError("Strona otworzyła się bez treści")
                                }
                            }
                        }
                    }

                    override fun shouldOverrideUrlLoading(
                        view: WebView,
                        request: WebResourceRequest
                    ): Boolean {
                        val uri = request.url
                        val scheme = uri.scheme?.lowercase()
                        if (scheme == "https" || scheme == "http") return false

                        return try {
                            context.startActivity(Intent(Intent.ACTION_VIEW, uri))
                            true
                        } catch (_: Exception) {
                            true
                        }
                    }
                }

                onWebViewCreated(this)
                loadUrl(KOSMITA_URL)
            }
        }
    )
}

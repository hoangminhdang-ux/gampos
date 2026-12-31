package vn.gam.printbridge.cloud

import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import vn.gam.printbridge.core.HttpResult
import vn.gam.printbridge.core.PollHttp
import java.util.concurrent.TimeUnit

/** POST toi GAMPOS. Chi di ra ngoai, khong mo cong nao; khong di theo chuyen huong. */
class GamposHttp : PollHttp {
    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(15, TimeUnit.SECONDS)
        .writeTimeout(15, TimeUnit.SECONDS)
        .followRedirects(false)
        .followSslRedirects(false)
        .build()
    private val json = "application/json".toMediaType()

    override fun post(url: String, body: String): HttpResult {
        val req = Request.Builder().url(url).header("User-Agent", "GAM Print Bridge Android").post(body.toRequestBody(json)).build()
        client.newCall(req).execute().use { res -> return HttpResult(res.code, res.body?.string().orEmpty()) }
    }
}

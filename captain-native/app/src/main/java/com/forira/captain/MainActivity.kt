package com.forira.captain

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.location.LocationListener
import android.location.LocationManager
import android.media.AudioManager
import android.media.ToneGenerator
import android.net.Uri
import android.os.Bundle
import android.os.Looper
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import coil.compose.AsyncImage
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.compose.ui.window.Dialog
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import org.osmdroid.config.Configuration
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.Marker
import org.osmdroid.views.overlay.Polyline
import java.io.IOException
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.concurrent.TimeUnit

// Native Kotlin / Jetpack Compose captain client.
private val Navy = Color(0xFF101C2B)
private val Panel = Color(0xFF1B2A3B)
private val Orange = Color(0xFFFF7139)
private val Muted = Color(0xFF9EADBC)
private val White = Color(0xFFF7F9FC)
private val Green = Color(0xFF20B486)

data class ChatMessage(val id: String, val senderId: String, val message: String, val createdAt: String)

data class CaptainOrder(
    val id: String, val pickup: String, val dropoff: String,
    val fee: String, val distance: String, val status: String,
    val packageDescription: String, val paymentMethod: String,
    val pickupLat: Double?, val pickupLng: Double?, val dropoffLat: Double?, val dropoffLng: Double?
)

class CaptainApi {
    private val http = OkHttpClient.Builder().callTimeout(25, TimeUnit.SECONDS).build()
    private val base = BuildConfig.SUPABASE_URL.trimEnd('/')
    private val key = BuildConfig.SUPABASE_ANON_KEY
    private val jsonType = "application/json; charset=utf-8".toMediaType()

    private suspend fun call(path: String, method: String = "GET", token: String? = null, body: JSONObject? = null): String =
        withContext(Dispatchers.IO) {
            val builder = Request.Builder().url("$base/$path").header("apikey", key)
                .header("Accept", "application/json")
            if (!token.isNullOrBlank()) builder.header("Authorization", "Bearer $token")
            if (body != null) builder.header("Content-Type", "application/json")
            when (method) {
                "POST" -> builder.post((body ?: JSONObject()).toString().toRequestBody(jsonType))
                "PATCH" -> builder.patch((body ?: JSONObject()).toString().toRequestBody(jsonType))
                else -> builder.get()
            }
            http.newCall(builder.build()).execute().use { response ->
                val text = response.body?.string().orEmpty()
                if (!response.isSuccessful) {
                    val message = try { JSONObject(text).optString("message", JSONObject(text).optString("msg", text)) } catch (_: Exception) { text }
                    throw IOException(message.ifBlank { "HTTP ${response.code}" })
                }
                text
            }
        }

    suspend fun signIn(identifier: String, password: String): JSONObject {
        if (identifier.contains("@")) {
            return JSONObject(call("auth/v1/token?grant_type=password", "POST", body = JSONObject()
                .put("email", identifier).put("password", password)))
        }
        val result = JSONObject(call("functions/v1/captain-phone-login", "POST", body = JSONObject()
            .put("phone", identifier).put("password", password)))
        if (!result.has("access_token")) throw IOException(result.optString("error", "رقم الموبايل أو كلمة المرور غير صحيحة"))
        return result
    }

    suspend fun currentUser(token: String): String {
        val user = JSONObject(call("auth/v1/user", token=token))
        return user.optString("id").takeIf { it.isNotBlank() } ?: throw IOException("تعذر تحديد حساب الكابتن")
    }

    suspend fun refreshSession(refreshToken: String): JSONObject =
        JSONObject(call("auth/v1/token?grant_type=refresh_token", "POST",
            body = JSONObject().put("refresh_token", refreshToken)))

    suspend fun validateCaptain(token: String, uid: String) {
        val rows = JSONArray(call("rest/v1/profiles?select=role,is_active&id=eq.$uid&limit=1", token=token))
        if (rows.length() == 0) throw IOException("الحساب غير مكتمل. تواصل مع دعم فوريرا.")
        val account = rows.getJSONObject(0)
        if (account.optString("role") != "driver") throw IOException("هذا الحساب ليس حساب كابتن.")
        if (!account.optBoolean("is_active", false)) throw IOException("حساب الكابتن موقوف حاليًا. تواصل مع الإدارة.")
    }

    suspend fun profile(token: String, uid: String): JSONObject? {
        val rows = JSONArray(call("rest/v1/driver_profiles?select=full_name,phone,vehicle_type,vehicle_plate,verification_status,is_available,driver_type,avatar_url&user_id=eq.$uid&limit=1", token=token))
        return if (rows.length() == 0) null else rows.getJSONObject(0)
    }

    suspend fun uploadAvatar(token: String, uid: String, bytes: ByteArray, mimeType: String): String {
        if (bytes.isEmpty() || bytes.size > 5 * 1024 * 1024) throw IOException("حجم الصورة يجب ألا يتجاوز 5 ميجابايت")
        val extension = when (mimeType.lowercase(Locale.ROOT)) {
            "image/png" -> "png"
            "image/webp" -> "webp"
            else -> "jpg"
        }
        val objectPath = uid + "/avatar-" + System.currentTimeMillis() + "." + extension
        withContext(Dispatchers.IO) {
            val request = Request.Builder()
                .url(base + "/storage/v1/object/forira-driver-photos/" + objectPath)
                .header("apikey", key)
                .header("Authorization", "Bearer " + token)
                .header("x-upsert", "true")
                .put(bytes.toRequestBody(mimeType.toMediaType()))
                .build()
            http.newCall(request).execute().use { response ->
                if (!response.isSuccessful) {
                    val detail = response.body?.string().orEmpty()
                    throw IOException(if (detail.isBlank()) "تعذر رفع الصورة (" + response.code + ")" else detail)
                }
            }
        }
        val publicUrl = base + "/storage/v1/object/public/forira-driver-photos/" + objectPath
        call("rest/v1/rpc/forira_update_driver_avatar", "POST", token,
            JSONObject().put("p_avatar_url", publicUrl))
        return publicUrl
    }

    suspend fun updateLocation(token: String, uid: String, latitude: Double, longitude: Double) {
        val body = JSONObject()
            .put("current_lat", latitude)
            .put("current_lng", longitude)
             .put("location_updated_at", SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.format(Date()))
        call("rest/v1/driver_profiles?user_id=eq.$uid", "PATCH", token, body)
    }

    suspend fun orderContact(token: String, orderId: String): JSONObject =
        JSONObject(call("rest/v1/rpc/forira_get_order_contact", "POST", token,
            JSONObject().put("p_order_id", orderId)))

    suspend fun dismissOrder(token: String, uid: String, orderId: String) {
        call("rest/v1/driver_order_dismissals", "POST", token,
            JSONObject().put("driver_id", uid).put("order_id", orderId))
    }

    suspend fun orders(token: String, uid: String): List<CaptainOrder> {
        val fields = "select=id,pickup_address,pickup_lat,pickup_lng,dropoff_address,dropoff_lat,dropoff_lng,distance_km,delivery_fee,status,driver_id,created_at,package_description,payment_method"
        val pendingPath = "rest/v1/delivery_orders?$fields&driver_id=is.null&status=eq.pending&order=created_at.desc&limit=60"
        val activePath = "rest/v1/delivery_orders?$fields&driver_id=eq.$uid&status=in.(accepted,arrived_pickup,picked_up,arrived_dropoff)&order=created_at.desc&limit=60"
        val pending = JSONArray(call(pendingPath, token=token))
        val active = JSONArray(call(activePath, token=token))
        val combined = ArrayList<CaptainOrder>()
        fun append(rows: JSONArray) {
            for (i in 0 until rows.length()) {
                val o = rows.getJSONObject(i)
                val id = o.optString("id")
                if (id.isNotBlank()) combined.add(
                    CaptainOrder(id, o.optString("pickup_address","غير محدد"),
                        o.optString("dropoff_address","غير محدد"), o.optString("delivery_fee","—"),
                        o.optString("distance_km","—"), o.optString("status","pending"),
                        o.optString("package_description",""), o.optString("payment_method","cash"),
                        o.optDouble("pickup_lat", Double.NaN).takeIf { it.isFinite() },
                        o.optDouble("pickup_lng", Double.NaN).takeIf { it.isFinite() },
                        o.optDouble("dropoff_lat", Double.NaN).takeIf { it.isFinite() },
                        o.optDouble("dropoff_lng", Double.NaN).takeIf { it.isFinite() })
                )
            }
        }
        append(active)
        append(pending)
        val hiddenRows = JSONArray(call("rest/v1/driver_order_dismissals?select=order_id&driver_id=eq." + uid, token=token))
        val hiddenIds = (0 until hiddenRows.length()).map { hiddenRows.getJSONObject(it).optString("order_id") }.toSet()
        return combined.filter { it.status != "pending" || it.id !in hiddenIds }
    }

    suspend fun ratingSummary(token: String, uid: String): Pair<Double, Int> {
        val rows = JSONArray(call("rest/v1/driver_ratings?select=rating&driver_id=eq." + uid + "&limit=500", token=token))
        if (rows.length() == 0) return 0.0 to 0
        var total = 0
        for (i in 0 until rows.length()) total += rows.getJSONObject(i).optInt("rating")
        return (total.toDouble() / rows.length()) to rows.length()
    }

    suspend fun chatMessages(token: String, orderId: String): List<ChatMessage> {
        val path = "rest/v1/order_chat_messages?select=id,sender_id,message,created_at&order_id=eq." + orderId + "&order=created_at.asc&limit=100"
        val rows = JSONArray(call(path, token=token))
        return (0 until rows.length()).mapNotNull { i ->
            val row = rows.getJSONObject(i)
            val id = row.optString("id")
            if (id.isBlank()) null else ChatMessage(id, row.optString("sender_id"), row.optString("message"), row.optString("created_at"))
        }
    }

    suspend fun sendChatMessage(token: String, uid: String, orderId: String, message: String) {
        val clean = message.trim()
        if (clean.isBlank()) return
        if (clean.length > 1000) throw IOException("الرسالة طويلة جدًا")
        call("rest/v1/order_chat_messages", "POST", token,
            JSONObject().put("order_id", orderId).put("sender_id", uid).put("message", clean))
    }

    suspend fun completedOrders(token: String, uid: String): List<CaptainOrder> {
        val fields = "select=id,pickup_address,pickup_lat,pickup_lng,dropoff_address,dropoff_lat,dropoff_lng,distance_km,delivery_fee,status,driver_id,created_at,package_description,payment_method"
        val path = "rest/v1/delivery_orders?$fields&driver_id=eq.$uid&status=eq.delivered&order=created_at.desc&limit=50"
        val rows = JSONArray(call(path, token=token))
        return (0 until rows.length()).mapNotNull { i ->
            val o = rows.getJSONObject(i)
            val id = o.optString("id")
            if (id.isBlank()) null else CaptainOrder(
                id, o.optString("pickup_address","غير محدد"), o.optString("dropoff_address","غير محدد"),
                o.optString("delivery_fee","0"), o.optString("distance_km","—"), "delivered",
                o.optString("package_description",""), o.optString("payment_method","cash"),
                o.optDouble("pickup_lat", Double.NaN).takeIf { it.isFinite() },
                o.optDouble("pickup_lng", Double.NaN).takeIf { it.isFinite() },
                o.optDouble("dropoff_lat", Double.NaN).takeIf { it.isFinite() },
                o.optDouble("dropoff_lng", Double.NaN).takeIf { it.isFinite() }
            )
        }
    }

    suspend fun rpc(token: String, name: String, orderId: String? = null, available: Boolean? = null, nextStatus: String? = null) {
        val body = JSONObject()
        if (orderId != null) body.put("p_order_id", orderId)
        if (available != null) body.put("p_available", available)
        if (nextStatus != null) body.put("p_new_status", nextStatus)
        call("rest/v1/rpc/$name", "POST", token, body)
    }
}

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Configuration.getInstance().userAgentValue = packageName
        setContent { ForiraCaptainApp() }
    }
}

@Composable
fun ForiraCaptainApp() {
    val api = remember { CaptainApi() }
    val context = androidx.compose.ui.platform.LocalContext.current
    val prefs = remember { context.getSharedPreferences("forira_native_session", 0) }
    var token by remember { mutableStateOf(prefs.getString("access_token", null)) }
    var refreshToken by remember { mutableStateOf(prefs.getString("refresh_token", null)) }
    var uid by remember { mutableStateOf(prefs.getString("user_id", null)) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var profile by remember { mutableStateOf<JSONObject?>(null) }
    var orders by remember { mutableStateOf(listOf<CaptainOrder>()) }
    var completedOrders by remember { mutableStateOf(listOf<CaptainOrder>()) }
    var ratingAverage by remember { mutableStateOf(0.0) }
    var ratingCount by remember { mutableStateOf(0) }
    var selectedChatOrder by remember { mutableStateOf<CaptainOrder?>(null) }
    var chatMessages by remember { mutableStateOf(listOf<ChatMessage>()) }
    var chatInput by remember { mutableStateOf("") }
    var chatError by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf("") }
    var tab by remember { mutableStateOf("الرئيسية") }
    var avatarUploading by remember { mutableStateOf(false) }
    var knownPendingIds by remember { mutableStateOf<Set<String>?>(null) }
    val alertTone = remember { ToneGenerator(AudioManager.STREAM_NOTIFICATION, 80) }
    DisposableEffect(Unit) { onDispose { alertTone.release() } }
    val scope = rememberCoroutineScope()
    val currentBusy by rememberUpdatedState(busy)
    val photoPicker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri: Uri? ->
        if (uri != null && token != null && uid != null) {
            scope.launch {
                avatarUploading = true
                error = ""
                try {
                    val mime = context.contentResolver.getType(uri) ?: "image/jpeg"
                    val bytes = context.contentResolver.openInputStream(uri)?.use { it.readBytes() }
                        ?: throw IOException("تعذر قراءة الصورة")
                    api.uploadAvatar(token!!, uid!!, bytes, mime)
                    profile = api.profile(token!!, uid!!)
                } catch (e: Exception) {
                    error = e.message ?: "تعذر تحديث الصورة"
                } finally {
                    avatarUploading = false
                }
            }
        }
    }

    fun refresh() {
        val t = token ?: return
        val id = uid ?: return
        scope.launch {
            busy = true; error = ""
            try {
                var activeToken = t
                try {
                    api.validateCaptain(activeToken, id)
                } catch (authError: Exception) {
                    val savedRefreshToken = refreshToken
                    if (savedRefreshToken.isNullOrBlank()) throw authError
                    val renewed = api.refreshSession(savedRefreshToken)
                    activeToken = renewed.getString("access_token")
                    refreshToken = renewed.optString("refresh_token").takeIf { it.isNotBlank() } ?: savedRefreshToken
                    token = activeToken
                    prefs.edit().putString("access_token", activeToken)
                        .putString("refresh_token", refreshToken).apply()
                }
                api.validateCaptain(activeToken, id)
                profile = api.profile(activeToken, id)
                    ?: throw IOException("ملف الكابتن غير موجود. تواصل مع دعم فوريرا.")
                if (profile?.optString("verification_status") == "approved") {
                    val latestOrders = api.orders(activeToken, id)
                    val pendingIds = latestOrders.filter { it.status == "pending" }.map { it.id }.toSet()
                    val previousIds = knownPendingIds
                    if (previousIds != null && (pendingIds - previousIds).isNotEmpty()) {
                        alertTone.startTone(ToneGenerator.TONE_PROP_BEEP, 450)
                    }
                    knownPendingIds = pendingIds
                    orders = latestOrders
                    completedOrders = api.completedOrders(activeToken, id)
                    val rating = api.ratingSummary(activeToken, id)
                    ratingAverage = rating.first
                    ratingCount = rating.second
                } else {
                    knownPendingIds = emptySet()
                    orders = emptyList()
                    completedOrders = emptyList()
                }
            } catch (e: Exception) {
                error = e.message ?: "تعذر تحميل البيانات"
                if (error.contains("JWT", ignoreCase = true) || error.contains("token", ignoreCase = true) || error.contains("expired", ignoreCase = true) || error.contains("refresh", ignoreCase = true)) {
                    prefs.edit().clear().apply()
                    token = null; refreshToken = null; uid = null
                }
            } finally { busy = false }
        }
    }

    LaunchedEffect(token, uid) {
        if (token != null && uid != null) {
            refresh()
            while (true) {
                delay(15_000)
                if (!currentBusy) refresh()
            }
        }
    }

    LaunchedEffect(selectedChatOrder?.id, token) {
        val orderId = selectedChatOrder?.id
        val activeToken = token
        if (orderId != null && activeToken != null) {
            while (true) {
                try {
                    chatMessages = api.chatMessages(activeToken, orderId)
                    chatError = ""
                } catch (e: Exception) {
                    chatError = e.message ?: "تعذر تحميل المحادثة"
                }
                delay(3000)
            }
        } else {
            chatMessages = emptyList()
            chatInput = ""
        }
    }

    MaterialTheme(colorScheme = darkColorScheme(
        primary = Orange, secondary = Green, background = Navy, surface = Panel,
        onPrimary = Navy, onBackground = White, onSurface = White
    )) {
        Surface(Modifier.fillMaxSize(), color = Navy) {
            if (token == null || uid == null) {
                Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center) {
                    Text("FORIRA", color = Orange, fontSize = 36.sp, fontWeight = FontWeight.Black)
                    Text("CAPTAIN", color = White, fontSize = 13.sp, letterSpacing = 4.sp)
                    Spacer(Modifier.height(30.dp))
                    Text("أهلاً بيك يا كابتن", color = White, fontSize = 25.sp, fontWeight = FontWeight.Bold)
                    Text("سجّل دخولك وابدأ استقبال الرحلات", color = Muted)
                    Spacer(Modifier.height(24.dp))
                    OutlinedTextField(email, { email = it }, label = { Text("البريد الإلكتروني أو رقم الموبايل") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    Spacer(Modifier.height(12.dp))
                    OutlinedTextField(password, { password = it }, label = { Text("كلمة المرور") }, modifier = Modifier.fillMaxWidth(), singleLine = true)
                    if (error.isNotBlank()) Text(error, color = Orange, modifier = Modifier.padding(top=12.dp))
                    Spacer(Modifier.height(18.dp))
                    Button(onClick = {
                        scope.launch {
                            busy = true; error = ""
                            try {
                                val result = api.signIn(email.trim(), password)
                                val newAccessToken = result.getString("access_token")
                                val newUserId = result.optJSONObject("user")?.optString("id")
                                    ?: result.optString("user_id").takeIf { it.isNotBlank() }
                                    ?: api.currentUser(newAccessToken)
                                api.validateCaptain(newAccessToken, newUserId)
                                token = newAccessToken
                                uid = newUserId
                                refreshToken = result.optString("refresh_token").takeIf { it.isNotBlank() }
                                prefs.edit().putString("access_token", newAccessToken)
                                    .putString("refresh_token", refreshToken)
                                    .putString("user_id", newUserId).apply()
                            } catch (e: Exception) { error = e.message ?: "تعذر تسجيل الدخول" }
                            finally { busy = false }
                        }
                    }, enabled = !busy && email.isNotBlank() && password.length >= 6, modifier = Modifier.fillMaxWidth(), colors = ButtonDefaults.buttonColors(containerColor=Orange)) {
                        Text(if (busy) "جارٍ الدخول..." else "تسجيل الدخول", color=Navy, fontWeight=FontWeight.Bold)
                    }
                    Text("يمكنك الدخول بالبريد أو رقم الهاتف المسجل", color=Muted, fontSize=12.sp, modifier=Modifier.padding(top=16.dp))
                }
            } else {
                Column(Modifier.fillMaxSize()) {
                    Row(Modifier.fillMaxWidth().padding(horizontal=18.dp, vertical=14.dp), horizontalArrangement=Arrangement.SpaceBetween, verticalAlignment=Alignment.CenterVertically) {
                        Column {
                            Text("🛵  FORIRA", color=Orange, fontWeight=FontWeight.Black, fontSize=24.sp)
                            Text("تطبيق الكابتن • الإسكندرية", color=Muted, fontSize=12.sp)
                        }
                        Column(horizontalAlignment=Alignment.End) {
                            Text(profile?.optString("full_name","كابتن فوريرا") ?: "كابتن فوريرا", color=White, fontWeight=FontWeight.Bold)
                            Text(
                        when (profile?.optString("verification_status")) {
                            "approved" -> if (profile?.optBoolean("is_available",false)==true) "متاح لاستقبال الرحلات" else "غير متاح حالياً"
                            "rejected" -> "الحساب مرفوض — راجع الإدارة"
                            else -> "الحساب قيد المراجعة"
                        },
                        color=if(profile?.optString("verification_status")=="approved" && profile?.optBoolean("is_available",false)==true) Green else Muted,
                        fontSize=11.sp
                    )
                        }
                    }
                    Row(Modifier.fillMaxWidth().padding(horizontal=12.dp), horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                        listOf("الرئيسية","الطلبات","الأرباح","حسابي").forEach { label ->
                            val selected = tab == label
                            TextButton(onClick={tab=label}, colors=ButtonDefaults.textButtonColors(contentColor=if(selected) Orange else Muted)) {
                                Text(label, fontWeight=if(selected) FontWeight.Bold else FontWeight.Normal)
                            }
                        }
                    }
                    if (error.isNotBlank()) Text(error, color=Orange, modifier=Modifier.padding(horizontal=18.dp))
                    when(tab) {
                        "الرئيسية" -> LazyColumn(Modifier.weight(1f).fillMaxWidth()) {
                            item {
                                Box(Modifier.fillMaxWidth().height(245.dp).padding(horizontal=14.dp)) {
                                    AlexandriaMap(orders.firstOrNull { it.status != "pending" } ?: orders.firstOrNull())
                                }
                            }
                            item {
                                Row(Modifier.fillMaxWidth().padding(horizontal=14.dp, vertical=10.dp), horizontalArrangement=Arrangement.spacedBy(10.dp)) {
                                    InfoTile("طلبات جديدة", orders.count { it.status == "pending" }.toString(), Modifier.weight(1f))
                                    InfoTile("رحلات جارية", orders.count { it.status != "pending" }.toString(), Modifier.weight(1f))
                                }
                            }
                            item {
                                if (profile?.optString("verification_status") == "approved") {
                                    CaptainLocationPublisher(api, token!!, uid!!)
                                }
                                Row(Modifier.fillMaxWidth().padding(horizontal=14.dp, vertical=8.dp), horizontalArrangement=Arrangement.spacedBy(10.dp)) {
                                    Button(
                                        onClick={scope.launch { busy=true; try { api.rpc(token!!,"forira_set_driver_availability",available=!(profile?.optBoolean("is_available",false)?:false)); refresh() } catch(e:Exception){error=e.message?: "تعذر تغيير الحالة"} finally{busy=false} }},
                                        enabled=!busy && profile?.optString("verification_status")=="approved",
                                        modifier=Modifier.weight(1f).heightIn(min=54.dp),
                                        colors=ButtonDefaults.buttonColors(containerColor=Orange)
                                    ) {
                                        Text(if(profile?.optBoolean("is_available",false)==true) "إيقاف استقبال الطلبات" else "ابدأ استقبال الطلبات", color=Navy, fontWeight=FontWeight.Bold)
                                    }
                                    OutlinedButton(onClick={ refresh() }, enabled=!busy, modifier=Modifier.weight(1f).heightIn(min=54.dp)) { Text("تحديث الطلبات") }
                                }
                            }
                            item {
                                Row(Modifier.fillMaxWidth().padding(horizontal=16.dp, vertical=10.dp), horizontalArrangement=Arrangement.SpaceBetween, verticalAlignment=Alignment.CenterVertically) {
                                    Text("طلبات جديدة متاحة لك", color=White, fontSize=18.sp, fontWeight=FontWeight.Bold)
                                    Text(orders.count { it.status == "pending" }.toString(), color=Orange, fontWeight=FontWeight.Black)
                                }
                            }
                            if (profile?.optString("verification_status") != "approved") {
                                item { Text("طلبات التوصيل ستظهر بعد اعتماد حسابك من الإدارة.", color=Muted, modifier=Modifier.padding(18.dp)) }
                            } else if (profile?.optBoolean("is_available", false) != true) {
                                item { Text("فعّل زر استقبال الطلبات حتى تظهر لك الطلبات الجديدة وتقدر تقبلها.", color=Muted, modifier=Modifier.padding(18.dp)) }
                            } else if (orders.none { it.status == "pending" }) {
                                item { Text("لا توجد طلبات جديدة حاليًا. سنعرض أي طلب جديد هنا تلقائيًا.", color=Muted, modifier=Modifier.padding(18.dp)) }
                            } else {
                                items(orders.filter { it.status == "pending" }, key={ it.id }) { order ->
                                    OrderCard(order, busy, onAccept={
                                        scope.launch { busy=true; try { api.rpc(token!!,"forira_claim_order",order.id); refresh() } catch(e:Exception){error=e.message?: "تعذر قبول الطلب"} finally{busy=false} }
                                    }, onAdvance={status ->
                                        scope.launch { busy=true; try { api.rpc(token!!,"forira_update_order_status",order.id,nextStatus=status); refresh() } catch(e:Exception){error=e.message?: "تعذر تحديث الرحلة"} finally{busy=false} }
                                    }, onChat={ selectedChatOrder = order }, onCall={
                                        scope.launch {
                                            try {
                                                val contact = api.orderContact(token!!, order.id)
                                                val phone = contact.optString("phone")
                                                if (phone.isBlank()) error = "رقم العميل غير متاح"
                                                else context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + phone)))
                                            } catch (e: Exception) { error = e.message ?: "تعذر جلب رقم العميل" }
                                        }
                                    }, onDismiss={
                                        scope.launch {
                                            try { api.dismissOrder(token!!, uid!!, order.id); refresh() }
                                            catch (e: Exception) { error = e.message ?: "تعذر رفض الطلب" }
                                        }
                                    }, onCancel={
                                        scope.launch {
                                            try { api.rpc(token!!, "forira_cancel_driver_order", order.id); refresh() }
                                            catch (e: Exception) { error = e.message ?: "تعذر إلغاء الرحلة" }
                                        }
                                    })
                                }
                            }
                            item { Spacer(Modifier.height(18.dp)) }
                        }
                        "الطلبات" -> LazyColumn(Modifier.weight(1f).padding(horizontal=14.dp)) {
                            item { Text("الرحلات المتاحة والحالية", color=White, fontSize=19.sp, fontWeight=FontWeight.Bold, modifier=Modifier.padding(vertical=12.dp)) }
                            items(orders) { order ->
                                OrderCard(order, busy, onAccept={
                                    scope.launch { busy=true; try { api.rpc(token!!,"forira_claim_order",order.id); refresh() } catch(e:Exception){error=e.message?: "تعذر قبول الطلب"} finally{busy=false} }
                                }, onAdvance={status ->
                                    scope.launch { busy=true; try { api.rpc(token!!,"forira_update_order_status",order.id,nextStatus=status); refresh() } catch(e:Exception){error=e.message?: "تعذر تحديث الرحلة"} finally{busy=false} }
                                }, onChat={ selectedChatOrder = order }, onCall={
                                    scope.launch {
                                        try {
                                            val contact = api.orderContact(token!!, order.id)
                                            val phone = contact.optString("phone")
                                            if (phone.isBlank()) error = "رقم العميل غير متاح"
                                            else context.startActivity(Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + phone)))
                                        } catch (e: Exception) { error = e.message ?: "تعذر جلب رقم العميل" }
                                    }
                                }, onDismiss={
                                    scope.launch {
                                        try { api.dismissOrder(token!!, uid!!, order.id); refresh() }
                                        catch (e: Exception) { error = e.message ?: "تعذر إخفاء الطلب" }
                                    }
                                }, onCancel={
                                    scope.launch {
                                        try { api.rpc(token!!, "forira_cancel_driver_order", order.id); refresh() }
                                        catch (e: Exception) { error = e.message ?: "تعذر إلغاء الرحلة" }
                                    }
                                })
                            }
                        }
                        "الأرباح" -> LazyColumn(Modifier.weight(1f).padding(horizontal=16.dp)) {
                            val grossTotal = completedOrders.sumOf { it.fee.toDoubleOrNull() ?: 0.0 }
                            item {
                                Text("ملخص الرحلات المكتملة", color=White, fontSize=21.sp, fontWeight=FontWeight.Bold, modifier=Modifier.padding(top=16.dp))
                                Text(String.format(Locale.US, "%.2f ج.م", grossTotal), color=Orange, fontSize=27.sp, fontWeight=FontWeight.Black, modifier=Modifier.padding(top=10.dp))
                                Text("إجمالي قيمة التوصيلات المكتملة قبل أي عمولة أو خصومات؛ ليس صافي مستحقات الكابتن.", color=Muted, fontSize=12.sp, modifier=Modifier.padding(vertical=10.dp))
                                Text("آخر الرحلات المكتملة", color=White, fontWeight=FontWeight.Bold, modifier=Modifier.padding(vertical=8.dp))
                            }
                            if (completedOrders.isEmpty()) {
                                item { Text("لا توجد رحلات مكتملة حتى الآن", color=Muted, modifier=Modifier.padding(vertical=12.dp)) }
                            } else {
                                items(completedOrders) { item ->
                                    Column(Modifier.fillMaxWidth().padding(bottom=10.dp).background(Panel, RoundedCornerShape(14.dp)).padding(14.dp)) {
                                        Text(item.fee + " ج.م", color=Orange, fontWeight=FontWeight.Bold)
                                        Text("من: " + item.pickup, color=White, modifier=Modifier.padding(top=4.dp))
                                        Text("إلى: " + item.dropoff, color=White, modifier=Modifier.padding(top=4.dp))
                                        Text("المسافة: " + item.distance + " كم", color=Muted, fontSize=12.sp, modifier=Modifier.padding(top=4.dp))
                                    }
                                }
                            }
                        }
                        else -> Column(Modifier.weight(1f).padding(20.dp)) {
                            Text("حساب الكابتن", color=White, fontSize=22.sp, fontWeight=FontWeight.Bold)
                            val avatarUrl = profile?.optString("avatar_url").orEmpty()
                            if (avatarUrl.isNotBlank()) {
                                AsyncImage(model=avatarUrl, contentDescription="صورة الكابتن", modifier=Modifier.size(104.dp).padding(top=12.dp))
                            } else {
                                Text("لا توجد صورة شخصية", color=Muted, modifier=Modifier.padding(top=12.dp))
                            }
                            OutlinedButton(
                                onClick={ photoPicker.launch("image/*") },
                                enabled=!avatarUploading,
                                modifier=Modifier.padding(top=8.dp)
                            ) {
                                Text(if(avatarUploading) "جارٍ رفع الصورة..." else "تغيير الصورة الشخصية")
                            }
                            val captainPhone = profile?.optString("phone").orEmpty()
                            Text(if(captainPhone.isBlank()) "—" else captainPhone, color=Muted)
                            Text(
                                if (ratingCount > 0) "تقييمك: " + String.format(Locale.US, "%.1f", ratingAverage) + " / 5  (" + ratingCount + ")"
                                else "لا توجد تقييمات بعد",
                                color=Orange,
                                modifier=Modifier.padding(top=8.dp)
                            )
                            if (captainPhone.isNotBlank()) {
                                OutlinedButton(
                                    onClick = {
                                        val dialIntent = Intent(Intent.ACTION_DIAL, Uri.parse("tel:" + captainPhone))
                                        context.startActivity(dialIntent)
                                    },
                                    modifier=Modifier.padding(top=6.dp)
                                ) { Text("اتصال هاتفي") }
                            }
                            Text(
                                when (profile?.optString("verification_status")) {
                                    "approved" -> "حالة التحقق: معتمد"
                                    "rejected" -> "حالة التحقق: مرفوض — تواصل مع الإدارة"
                                    else -> "حالة التحقق: قيد المراجعة"
                                },
                                color=if(profile?.optString("verification_status")=="approved") Green else Orange
                            )
                            OutlinedButton(onClick={
                                prefs.edit().clear().apply(); token=null; refreshToken=null; uid=null; profile=null; orders=emptyList(); completedOrders=emptyList()
                            }, modifier=Modifier.padding(top=24.dp)) { Text("تسجيل الخروج") }
                        }
                    }
                    if (busy) LinearProgressIndicator(Modifier.fillMaxWidth(), color=Orange)
                }
            }
            if (selectedChatOrder != null) {
                Dialog(onDismissRequest={ selectedChatOrder = null }) {
                    Column(Modifier.fillMaxWidth().heightIn(max=560.dp).background(Panel, RoundedCornerShape(20.dp)).padding(16.dp)) {
                        Row(Modifier.fillMaxWidth(), horizontalArrangement=Arrangement.SpaceBetween, verticalAlignment=Alignment.CenterVertically) {
                            Text("محادثة العميل", color=White, fontSize=18.sp, fontWeight=FontWeight.Bold)
                            TextButton(onClick={ selectedChatOrder = null }) { Text("إغلاق", color=Orange) }
                        }
                        Text("طلب: " + selectedChatOrder!!.id.take(8), color=Muted, fontSize=11.sp)
                        if (chatError.isNotBlank()) Text(chatError, color=Orange, fontSize=12.sp)
                        LazyColumn(Modifier.weight(1f, fill=false).fillMaxWidth().padding(vertical=10.dp)) {
                            items(chatMessages) { msg ->
                                val mine = msg.senderId == uid
                                Row(Modifier.fillMaxWidth(), horizontalArrangement=if(mine) Arrangement.End else Arrangement.Start) {
                                    Column(Modifier.widthIn(max=260.dp).padding(vertical=3.dp).background(if(mine) Navy else Color(0xFF304256), RoundedCornerShape(12.dp)).padding(10.dp)) {
                                        Text(if(mine) "أنت" else "العميل", color=Orange, fontSize=10.sp)
                                        Text(msg.message, color=White, fontSize=14.sp)
                                    }
                                }
                            }
                        }
                        Row(Modifier.fillMaxWidth(), verticalAlignment=Alignment.CenterVertically) {
                            OutlinedTextField(chatInput, { chatInput=it }, modifier=Modifier.weight(1f), placeholder={ Text("اكتب رسالتك") }, maxLines=3)
                            Spacer(Modifier.width(8.dp))
                            Button(
                                onClick={
                                    val textToSend = chatInput
                                    val orderId = selectedChatOrder?.id
                                    if (orderId != null && token != null && uid != null && textToSend.isNotBlank()) {
                                        scope.launch {
                                            try {
                                                api.sendChatMessage(token!!, uid!!, orderId, textToSend)
                                                chatInput = ""
                                                chatMessages = api.chatMessages(token!!, orderId)
                                                chatError = ""
                                            } catch(e: Exception) { chatError = e.message ?: "تعذر إرسال الرسالة" }
                                        }
                                    }
                                },
                                enabled=chatInput.isNotBlank()
                            ) { Text("إرسال") }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun CaptainLocationPublisher(api: CaptainApi, token: String, uid: String) {
    val context = androidx.compose.ui.platform.LocalContext.current
    val scope = rememberCoroutineScope()
    var sharing by remember { mutableStateOf(false) }
    var message by remember { mutableStateOf("مشاركة الموقع متوقفة") }
    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { result ->
        val granted = result[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            result[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        sharing = granted
        message = if (granted) "مشاركة الموقع تعمل أثناء فتح التطبيق" else "اسمح بالوصول للموقع لتفعيل التتبع"
    }

    DisposableEffect(sharing, token, uid) {
        if (!sharing) return@DisposableEffect onDispose { }
        val fine = context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
        val coarse = context.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED
        if (!fine && !coarse) {
            sharing = false
            message = "إذن الموقع غير متاح"
            return@DisposableEffect onDispose { }
        }
        val manager = context.getSystemService(android.content.Context.LOCATION_SERVICE) as LocationManager
        val listener = LocationListener { location ->
            scope.launch {
                try {
                    api.updateLocation(token, uid, location.latitude, location.longitude)
                    message = "آخر تحديث للموقع تم بنجاح"
                } catch (_: Exception) {
                    message = "تعذر إرسال الموقع — تحقق من الاتصال"
                }
            }
        }
        try {
            val provider = if (fine && manager.isProviderEnabled(LocationManager.GPS_PROVIDER))
                LocationManager.GPS_PROVIDER else LocationManager.NETWORK_PROVIDER
            manager.requestLocationUpdates(provider, 8000L, 10f, listener, Looper.getMainLooper())
        } catch (_: Exception) {
            sharing = false
            message = "تعذر الوصول إلى الموقع"
        }
        onDispose { manager.removeUpdates(listener) }
    }

    Column(Modifier.fillMaxWidth().padding(horizontal=14.dp, vertical=4.dp)) {
        Row(Modifier.fillMaxWidth(), verticalAlignment=Alignment.CenterVertically, horizontalArrangement=Arrangement.SpaceBetween) {
            Column(Modifier.weight(1f)) {
                Text("مشاركة موقع الكابتن", color=White, fontWeight=FontWeight.Bold)
                Text(message, color=Muted, fontSize=11.sp)
            }
            OutlinedButton(onClick = {
                if (sharing) {
                    sharing = false
                    message = "مشاركة الموقع متوقفة"
                } else {
                    permissionLauncher.launch(arrayOf(
                        Manifest.permission.ACCESS_FINE_LOCATION,
                        Manifest.permission.ACCESS_COARSE_LOCATION
                    ))
                }
            }) {
                Text(if (sharing) "إيقاف" else "تشغيل الموقع", color=if(sharing) Orange else White)
            }
        }
        Text("يتم إرسال الموقع أثناء استخدام التطبيق فقط.", color=Muted, fontSize=10.sp)
    }
}

@Composable
private fun InfoTile(title: String, value: String, modifier: Modifier = Modifier) {
    Column(modifier.background(Panel, RoundedCornerShape(16.dp)).padding(16.dp)) {
        Text(title, color=Muted, fontSize=12.sp); Text(value, color=White, fontSize=20.sp, fontWeight=FontWeight.Bold)
    }
}

private suspend fun fetchCaptainRoute(order: CaptainOrder): List<GeoPoint> = withContext(Dispatchers.IO) {
    val startLat = order.pickupLat
    val startLng = order.pickupLng
    val endLat = order.dropoffLat
    val endLng = order.dropoffLng
    if (startLat == null || startLng == null || endLat == null || endLng == null) return@withContext emptyList()
    try {
        val url = "https://router.project-osrm.org/route/v1/driving/" + startLng + "," + startLat + ";" +
            endLng + "," + endLat + "?overview=full&geometries=geojson"
        val client = OkHttpClient.Builder().callTimeout(15, TimeUnit.SECONDS).build()
        val request = Request.Builder().url(url).header("User-Agent", "FORIRA-Captain-Android").build()
        client.newCall(request).execute().use { response ->
            if (!response.isSuccessful) return@withContext emptyList()
            val root = JSONObject(response.body?.string().orEmpty())
            val routes = root.optJSONArray("routes") ?: return@withContext emptyList()
            if (routes.length() == 0) return@withContext emptyList()
            val coords = routes.getJSONObject(0).getJSONObject("geometry").getJSONArray("coordinates")
            (0 until coords.length()).map { i ->
                val point = coords.getJSONArray(i)
                GeoPoint(point.getDouble(1), point.getDouble(0))
            }
        }
    } catch (_: Exception) {
        emptyList()
    }
}

@Composable
private fun AlexandriaMap(order: CaptainOrder?) {
    var routePoints by remember(order?.id) { mutableStateOf(emptyList<GeoPoint>()) }
    LaunchedEffect(order?.id) {
        routePoints = if (order != null) fetchCaptainRoute(order) else emptyList()
    }
    AndroidView(factory = { ctx ->
        MapView(ctx).apply {
            setTileSource(TileSourceFactory.MAPNIK)
            setMultiTouchControls(true)
            controller.setZoom(12.5)
            controller.setCenter(GeoPoint(31.2001,29.9187))
        }
    }, update = { map ->
        map.overlays.clear()
        if (order != null && order.pickupLat != null && order.pickupLng != null &&
            order.dropoffLat != null && order.dropoffLng != null) {
            val pickup = GeoPoint(order.pickupLat, order.pickupLng)
            val dropoff = GeoPoint(order.dropoffLat, order.dropoffLng)
            if (routePoints.size > 1) {
                val routeLine = Polyline().apply {
                    setPoints(routePoints)
                    title = "مسار التوصيل"
                }
                map.overlays.add(routeLine)
            }
            map.overlays.add(Marker(map).apply {
                position = pickup
                title = "نقطة الاستلام"
                setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_BOTTOM)
            })
            map.overlays.add(Marker(map).apply {
                position = dropoff
                title = "نقطة التسليم"
                setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_BOTTOM)
            })
            map.controller.setZoom(13.5)
            map.controller.setCenter(GeoPoint((pickup.latitude + dropoff.latitude) / 2, (pickup.longitude + dropoff.longitude) / 2))
        } else {
            map.controller.setZoom(12.5)
            map.controller.setCenter(GeoPoint(31.2001,29.9187))
        }
        map.invalidate()
    }, modifier=Modifier.fillMaxSize())
}

@Composable
private fun OrderCard(order: CaptainOrder, busy: Boolean, onAccept: () -> Unit, onAdvance: (String) -> Unit, onChat: () -> Unit, onCall: () -> Unit, onDismiss: () -> Unit, onCancel: () -> Unit) {
    var confirmCancel by remember(order.id) { mutableStateOf(false) }
    var confirmReject by remember(order.id) { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth().padding(horizontal=14.dp, vertical=7.dp).background(Panel, RoundedCornerShape(20.dp)).padding(18.dp)) {
        Row(Modifier.fillMaxWidth(), horizontalArrangement=Arrangement.SpaceBetween) {
            Text(if(order.status=="pending") "طلب جديد" else "رحلة جارية", color=Orange, fontWeight=FontWeight.Bold)
            Text("${order.fee} ج.م", color=White, fontSize=18.sp, fontWeight=FontWeight.Black)
        }
        Spacer(Modifier.height(12.dp))
        Text("من: ${order.pickup}", color=White)
        Text("إلى: ${order.dropoff}", color=White, modifier=Modifier.padding(top=6.dp))
        if (order.packageDescription.isNotBlank()) {
            Text("تفاصيل الطلب: ${order.packageDescription}", color=Muted, fontSize=12.sp, modifier=Modifier.padding(top=8.dp))
        }
        Text("المسافة: ${order.distance} كم  •  الدفع: ${if(order.paymentMethod=="cash") "نقدي" else order.paymentMethod}", color=Muted, fontSize=12.sp, modifier=Modifier.padding(top=6.dp))
        Spacer(Modifier.height(12.dp))
        if(order.status=="pending") {
            Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                Button(onClick=onAccept, enabled=!busy, modifier=Modifier.weight(1f).heightIn(min=52.dp), colors=ButtonDefaults.buttonColors(containerColor=Green)) { Text("قبول الطلب ✓", color=Navy, fontWeight=FontWeight.Black) }
                OutlinedButton(onClick={ confirmReject=true }, enabled=!busy, modifier=Modifier.weight(1f).heightIn(min=52.dp), colors=ButtonDefaults.outlinedButtonColors(contentColor=Color(0xFFFF8A80))) { Text("رفض الطلب", fontWeight=FontWeight.Bold) }
            }
            if (confirmReject) {
                AlertDialog(
                    onDismissRequest={ confirmReject=false },
                    title={ Text("رفض الطلب") },
                    text={ Text("سيتم إخفاء الطلب من قائمتك فقط، وسيظل متاحًا لباقي الكباتن. هل تريد المتابعة؟") },
                    confirmButton={ TextButton(onClick={ confirmReject=false; onDismiss() }) { Text("تأكيد الرفض", color=Orange) } },
                    dismissButton={ TextButton(onClick={ confirmReject=false }) { Text("رجوع") } }
                )
            }
        } else {
            val next = when(order.status) {
                "accepted" -> "arrived_pickup"
                "arrived_pickup" -> "picked_up"
                "picked_up" -> "arrived_dropoff"
                else -> "delivered"
            }
            val label = when(order.status) {
                "accepted" -> "وصلت لنقطة الاستلام"
                "arrived_pickup" -> "تأكيد استلام الطلب"
                "picked_up" -> "وصلت لنقطة التسليم"
                else -> "إنهاء الرحلة"
            }
            Button(onClick={onAdvance(next)}, enabled=!busy, colors=ButtonDefaults.buttonColors(containerColor=Green)) { Text(label, color=Navy) }
            Spacer(Modifier.height(8.dp))
            Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                OutlinedButton(onClick=onChat, enabled=!busy, modifier=Modifier.weight(1f)) { Text("محادثة العميل") }
                OutlinedButton(onClick=onCall, enabled=!busy, modifier=Modifier.weight(1f)) { Text("اتصال بالعميل") }
            }
            if (order.status=="accepted" || order.status=="arrived_pickup") {
                TextButton(onClick={ confirmCancel=true }, enabled=!busy) { Text("إلغاء الرحلة", color=Orange) }
            }
            if (confirmCancel) {
                AlertDialog(
                    onDismissRequest={ confirmCancel=false },
                    title={ Text("تأكيد إلغاء الرحلة") },
                    text={ Text("يمكن الإلغاء قبل استلام الشحنة فقط. هل تريد المتابعة؟") },
                    confirmButton={ TextButton(onClick={ confirmCancel=false; onCancel() }) { Text("تأكيد الإلغاء", color=Orange) } },
                    dismissButton={ TextButton(onClick={ confirmCancel=false }) { Text("رجوع") } }
                )
            }
        }
    }
}

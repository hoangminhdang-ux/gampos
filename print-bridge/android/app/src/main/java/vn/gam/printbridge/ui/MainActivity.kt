package vn.gam.printbridge.ui

import android.Manifest
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.ui.Alignment
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.sp
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.core.view.WindowCompat
import vn.gam.printbridge.App
import vn.gam.printbridge.BridgeRuntime
import vn.gam.printbridge.service.BridgeService

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val runtime = (application as App).runtime
        // Nen sang: dung bieu tuong toi cho thanh trang thai va thanh dieu huong.
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = true
            isAppearanceLightNavigationBars = true
        }
        // Mo app (khong phai xoay man hinh): tu bat bridge neu bat "Tu bat".
        if (savedInstanceState == null && runtime.configStore.current.settings.autoStart) BridgeService.start(this)
        setContent {
            // Cung bo mau voi app Windows: nut chinh nen den chu trang, nen xanh rat nhat, khung trang.
            val colors = lightColorScheme(
                primary = INK, onPrimary = Color.White, secondary = BLUE, onSecondary = Color.White,
                background = PAGE, onBackground = INK, surface = PAGE, onSurface = INK, onSurfaceVariant = MUTE,
                surfaceVariant = Color.White, surfaceContainer = Color.White, surfaceContainerLow = Color.White, surfaceContainerHigh = Color.White, surfaceContainerHighest = Color.White,
                outline = EDGE, outlineVariant = LINE, error = Color(0xFFB3261E),
            )
            MaterialTheme(colorScheme = colors) {
                Surface(Modifier.fillMaxSize()) { BridgeApp(runtime) }
            }
        }
    }
}

private val TABS = listOf("Kết nối", "Máy in", "Phiếu", "Nhật ký")

/** Dau trang trang: bieu tuong xanh + ten dam ben trai, trang thai ben phai. */
@Composable
private fun Header(runtime: BridgeRuntime) {
    Row(
        Modifier.fillMaxWidth().background(Color.White).statusBarsPadding().padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 8.dp),
        verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Canvas(Modifier.size(32.dp).background(BLUE, RoundedCornerShape(8.dp))) {
            val u = size.width / 32f
            drawRect(Color.White, Offset(10 * u, 6 * u), Size(12 * u, 5 * u))
            drawRect(Color.White, Offset(6 * u, 12 * u), Size(20 * u, 9 * u))
            drawRect(BLUE, Offset(10 * u, 17 * u), Size(12 * u, 4 * u))
            drawRect(Color.White, Offset(10 * u, 19 * u), Size(12 * u, 8 * u))
        }
        Text("GAM Print Bridge", fontSize = 19.sp, fontWeight = FontWeight.ExtraBold, color = INK, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
        StatusBadge(runtime)
    }
}

/** Thanh dieu huong kieu menu web: chu dam, muc dang chon co gach chan xanh. */
@Composable
private fun NavTabs(selected: Int, onPick: (Int) -> Unit) {
    Column(Modifier.fillMaxWidth().background(Color.White)) {
        Row(Modifier.padding(horizontal = 8.dp)) {
            TABS.forEachIndexed { i, label ->
                Column(Modifier.clickable { onPick(i) }.padding(horizontal = 10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                    Text(label, fontSize = 15.sp, fontWeight = FontWeight.Bold, color = if (i == selected) INK else MUTE, modifier = Modifier.padding(top = 10.dp, bottom = 8.dp))
                    Box(Modifier.width(44.dp).height(3.dp).background(if (i == selected) BLUE else Color.Transparent))
                }
            }
        }
        Divider()
    }
}

@Composable
private fun Divider() = Box(Modifier.fillMaxWidth().height(1.dp).background(LINE))

@Composable
fun BridgeApp(runtime: BridgeRuntime) {
    // Android 13+: xin quyen thong bao de hien thong bao thuong truc cua foreground service.
    val askNotification = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) {}
    LaunchedEffect(Unit) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) askNotification.launch(Manifest.permission.POST_NOTIFICATIONS)
    }

    BoxWithConstraints(Modifier.fillMaxSize()) {
        if (maxWidth >= 840.dp) {
            // Tablet / man hinh rong: hai cot, khong can thanh dieu huong.
            Scaffold(topBar = { Column { Header(runtime); Divider() } }) { inner ->
                Row(Modifier.padding(inner).padding(top = 8.dp).fillMaxSize()) {
                    // Mot vung cuon cho ca cot trai, khong cat muc nao.
                    Column(Modifier.weight(1f).fillMaxHeight().verticalScroll(rememberScrollState())) {
                        ConnectionContent(runtime)
                        PrintersContent(runtime)
                    }
                    Column(Modifier.weight(1f).fillMaxHeight()) {
                        JobsScreen(runtime, Modifier.weight(1.4f))
                        LogScreen(Modifier.weight(1f))
                    }
                }
            }
        } else {
            // Phone: moi man hinh mot tab.
            var tab by rememberSaveable { mutableIntStateOf(0) }
            Scaffold(topBar = { Column { Header(runtime); NavTabs(tab) { tab = it } } }) { inner ->
                val m = Modifier.padding(inner).padding(top = 8.dp).fillMaxSize()
                when (tab) {
                    0 -> ConnectionScreen(runtime, m)
                    1 -> PrintersScreen(runtime, m)
                    2 -> JobsScreen(runtime, m)
                    else -> LogScreen(m)
                }
            }
        }
    }
}

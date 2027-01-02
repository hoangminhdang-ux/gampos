package vn.gam.printbridge.label

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Phan dung API Android: trang in thu va anh xem truoc. Bitmap in that do GAMPOS ve san. */
object Pages {
    /** Trang "In thu" ve tai cho (khong qua GAMPOS), de kiem may in va kho giay. */
    fun sample(width: Int, title: String): Mono {
        val height = 200
        val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawColor(Color.WHITE)
        val bold = Paint().apply { color = Color.BLACK; textSize = 34f; typeface = Typeface.DEFAULT_BOLD; isAntiAlias = false }
        val normal = Paint().apply { color = Color.BLACK; textSize = 26f; isAntiAlias = false }
        c.drawText(title, 4f, 40f, bold)
        c.drawRect(0f, 56f, width.toFloat(), 59f, bold)
        c.drawText("Cà phê sữa đá, bạc xỉu", 4f, 100f, normal)
        c.drawText("In thử " + SimpleDateFormat("HH:mm dd/MM", Locale.US).format(Date()), 4f, 140f, normal)
        c.drawRect(0f, 0f, 3f, height.toFloat(), bold)
        c.drawRect(width - 3f, 0f, width.toFloat(), height.toFloat(), bold)
        val px = IntArray(width * height)
        bmp.getPixels(px, 0, width, 0, 0, width, height)
        bmp.recycle()
        return Encoder.toMono(px, width, height)
    }

    /** Luu trang thanh PNG (toi da [maxRows] dong dau) de hien trong danh sach job. */
    fun savePng(page: Mono, file: File, maxRows: Int = 1200) {
        val h = minOf(page.height, maxRows)
        val px = IntArray(page.width * h)
        for (y in 0 until h) for (x in 0 until page.width) px[y * page.width + x] = if (page.black(x, y)) Color.BLACK else Color.WHITE
        val bmp = Bitmap.createBitmap(px, page.width, h, Bitmap.Config.ARGB_8888)
        file.parentFile?.mkdirs()
        file.outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
        bmp.recycle()
    }
}

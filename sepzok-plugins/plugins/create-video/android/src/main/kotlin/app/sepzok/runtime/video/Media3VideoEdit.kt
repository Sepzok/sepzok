package app.sepzok.runtime.video

import android.content.ContentValues
import android.content.Context
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Log
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.effect.Crop
import androidx.media3.effect.Presentation
import androidx.media3.transformer.Composition
import androidx.media3.transformer.EditedMediaItem
import androidx.media3.transformer.EditedMediaItemSequence
import androidx.media3.transformer.Effects
import androidx.media3.transformer.ExportException
import androidx.media3.transformer.ExportResult
import androidx.media3.transformer.Transformer
import app.sepzok.plugin.VideoPublish
import app.sepzok.plugin.VideoRuntime
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

@UnstableApi
class Media3VideoEdit(
    appContext: Context,
    private val onNativeEvent: ((JSONObject) -> Unit)?,
) : VideoRuntime {
    private val context = appContext.applicationContext
    private val executor = Executors.newSingleThreadExecutor()
    private val busy = AtomicBoolean(false)
    private val cancelled = AtomicBoolean(false)
    private var pending: Pending? = null
    private var transformer: Transformer? = null
    private var exportFile: File? = null

    override var onNeedPick: ((source: String, requestId: String) -> Unit)? = null

    override fun rpc(method: String, bodyJson: String?): String {
        return try {
            val body = if (bodyJson.isNullOrBlank()) JSONObject() else JSONObject(bodyJson)
            when (method) {
                "available" ->
                    VideoEditJson.ok(JSONObject().put("available", true))
                "editAsync" -> startEdit(VideoEditRequest.parse(body))
                "cancel" -> {
                    cancelActive()
                    VideoEditJson.ok(JSONObject().put("cancelled", true))
                }
                else -> VideoEditJson.err(400, "未知方法：$method", "unknown_method")
            }
        } catch (e: VideoEditException) {
            VideoEditJson.err(e.status, e.message ?: "剪辑失败", e.code, e.detail)
        } catch (e: Throwable) {
            Log.e(TAG, "videoRpc failed", e)
            VideoEditJson.err(500, "剪辑异常，请稍后再试", "video_bridge_error")
        }
    }

    override fun onPickedVideo(uri: Uri?) {
        val job = pending ?: return
        if (uri == null) {
            finishCancel(job.requestId)
            return
        }
        job.uris.add(uri)
        if (job.uris.size < job.need) {
            onNeedPick?.invoke("album", job.requestId)
            return
        }
        executor.execute { export(job) }
    }

    override fun shutdown() {
        cancelActive()
        executor.shutdownNow()
    }

    private fun startEdit(req: VideoEditRequest): String {
        if (!busy.compareAndSet(false, true)) {
            throw VideoEditException(409, "正在剪辑，请稍后再试", "busy")
        }
        cancelled.set(false)
        val requestId = UUID.randomUUID().toString()
        val need = if (req.op == "trim") 1 else 2
        pending = Pending(requestId, req, need)
        onNeedPick?.invoke("album", requestId)
            ?: run {
                busy.set(false)
                pending = null
                throw VideoEditException(501, "当前环境不能打开相册", "unsupported")
            }
        return VideoEditJson.ok(
            JSONObject().put("started", true).put("requestId", requestId),
        )
    }

    private fun export(job: Pending) {
        var temp: File? = null
        try {
            val clips = job.uris.map { probe(it) }
            temp = File(context.cacheDir, "video-edit-${job.requestId}.mp4")
            if (temp.exists()) temp.delete()
            exportFile = temp
            val transformer = buildTransformer { result ->
                try {
                    if (cancelled.get()) {
                        return@buildTransformer
                    }
                    if (result != null) {
                        emitError(job.requestId, result)
                    } else {
                        val published = publishMovie(temp, "clip-${job.requestId.take(8)}.mp4")
                        emitDone(job.requestId, published, clips, job.req)
                    }
                } finally {
                    if (!cancelled.get()) {
                        clearJob()
                    }
                }
            }
            this.transformer = transformer
            when (job.req.op) {
                "sideBySide" -> startSideBySide(transformer, clips[0], clips[1], temp)
                "trim" -> startTrim(transformer, clips[0], job.req, temp)
                "concat" -> startConcat(transformer, clips[0], clips[1], temp)
                else -> throw VideoEditException(400, "请选择拼接、裁切或连接", "unknown_op")
            }
        } catch (e: VideoEditException) {
            temp?.delete()
            emit(
                JSONObject()
                    .put("event", "error")
                    .put("phase", "error")
                    .put("requestId", job.requestId)
                    .put("error", e.message)
                    .put("code", e.code),
            )
            clearJob()
        } catch (e: Throwable) {
            Log.e(TAG, "export failed", e)
            temp?.delete()
            emit(
                JSONObject()
                    .put("event", "error")
                    .put("phase", "error")
                    .put("requestId", job.requestId)
                    .put("error", "这台手机现在剪不了这段视频")
                    .put("code", "encoder_unavailable"),
            )
            clearJob()
        }
    }

    private fun startSideBySide(
        transformer: Transformer,
        left: Clip,
        right: Clip,
        out: File,
    ) {
        val plan = VideoEditLayout.sideBySide(
            left.width,
            left.height,
            left.durationUs,
            right.width,
            right.height,
            right.durationUs,
            left.hasAudio,
        )
        require(plan.graph.compositor == "multiple-input")
        require(plan.leftCrop == VideoEditLayout.LEFT_HALF)
        require(plan.rightCrop == VideoEditLayout.RIGHT_HALF)
        val leftItem =
            EditedMediaItem.Builder(MediaItem.fromUri(left.uri))
                .setDurationUs(plan.durationUs)
                .setRemoveAudio(plan.audioFrom != "left")
                .setEffects(
                    Effects(
                        emptyList(),
                        listOf(
                            Crop(
                                plan.leftCrop.left,
                                plan.leftCrop.right,
                                plan.leftCrop.bottom,
                                plan.leftCrop.top,
                            ),
                            Presentation.createForHeight(plan.commonHeight),
                        ),
                    ),
                )
                .build()
        val rightItem =
            EditedMediaItem.Builder(MediaItem.fromUri(right.uri))
                .setDurationUs(plan.durationUs)
                .setRemoveAudio(true)
                .setEffects(
                    Effects(
                        emptyList(),
                        listOf(
                            Crop(
                                plan.rightCrop.left,
                                plan.rightCrop.right,
                                plan.rightCrop.bottom,
                                plan.rightCrop.top,
                            ),
                            Presentation.createForHeight(plan.commonHeight),
                        ),
                    ),
                )
                .build()
        val composition =
            Composition.Builder(
                EditedMediaItemSequence.Builder(leftItem).build(),
                EditedMediaItemSequence.Builder(rightItem).build(),
            )
                .setVideoCompositorSettings(SideBySideCompositor(plan))
                .build()
        transformer.start(composition, out.absolutePath)
    }

    private fun startTrim(transformer: Transformer, clip: Clip, req: VideoEditRequest, out: File) {
        val startMs = req.startMs ?: throw VideoEditException(400, "裁切时间无效", "trim_range")
        val endMs = req.endMs ?: throw VideoEditException(400, "裁切时间无效", "trim_range")
        val item =
            MediaItem.Builder()
                .setUri(clip.uri)
                .setClippingConfiguration(
                    MediaItem.ClippingConfiguration.Builder()
                        .setStartPositionMs(startMs)
                        .setEndPositionMs(endMs)
                        .build(),
                )
                .build()
        transformer.start(EditedMediaItem.Builder(item).build(), out.absolutePath)
    }

    private fun startConcat(transformer: Transformer, first: Clip, second: Clip, out: File) {
        val sequence =
            EditedMediaItemSequence.Builder(
                EditedMediaItem.Builder(MediaItem.fromUri(first.uri)).build(),
                EditedMediaItem.Builder(MediaItem.fromUri(second.uri)).build(),
            ).build()
        transformer.start(Composition.Builder(sequence).build(), out.absolutePath)
    }

    private fun buildTransformer(onDone: (ExportException?) -> Unit): Transformer {
        return Transformer.Builder(context)
            .setVideoMimeType(MimeTypes.VIDEO_H264)
            .setAudioMimeType(MimeTypes.AUDIO_AAC)
            .addListener(
                object : Transformer.Listener {
                    override fun onCompleted(composition: Composition, result: ExportResult) {
                        onDone(null)
                    }

                    override fun onError(
                        composition: Composition,
                        result: ExportResult,
                        exception: ExportException,
                    ) {
                        onDone(exception)
                    }
                },
            )
            .build()
    }

    private fun probe(uri: Uri): Clip {
        val retriever = MediaMetadataRetriever()
        try {
            retriever.setDataSource(context, uri)
            val width = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_WIDTH)
                ?.toIntOrNull() ?: 0
            val height = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT)
                ?.toIntOrNull() ?: 0
            val rotation = retriever.extractMetadata(
                MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION,
            )?.toIntOrNull() ?: 0
            val durationMs = retriever.extractMetadata(
                MediaMetadataRetriever.METADATA_KEY_DURATION,
            )?.toLongOrNull() ?: 0L
            val hasAudio = retriever.extractMetadata(
                MediaMetadataRetriever.METADATA_KEY_HAS_AUDIO,
            ) == "yes"
            val (w, h) = VideoEditLayout.displaySize(width, height, rotation)
            if (w <= 0 || h <= 0 || durationMs <= 0) {
                throw VideoEditException(400, "读不到这段视频", "bad_media")
            }
            return Clip(uri, w, h, durationMs * 1000L, hasAudio)
        } catch (e: VideoEditException) {
            throw e
        } catch (e: Throwable) {
            throw VideoEditException(400, "读不到这段视频", "bad_media", e.message)
        } finally {
            retriever.release()
        }
    }

    private fun publishMovie(file: File, name: String): Published {
        val values = ContentValues().apply {
            put(MediaStore.MediaColumns.DISPLAY_NAME, name)
            put(MediaStore.MediaColumns.MIME_TYPE, "video/mp4")
            put(MediaStore.MediaColumns.IS_PENDING, 1)
            if (Build.VERSION.SDK_INT >= 29) {
                put(
                    MediaStore.MediaColumns.RELATIVE_PATH,
                    Environment.DIRECTORY_MOVIES + "/" + VideoPublish.folder(),
                )
            }
        }
        val uri =
            context.contentResolver.insert(MediaStore.Video.Media.EXTERNAL_CONTENT_URI, values)
                ?: throw VideoEditException(500, "存不到这台手机", "save_failed")
        try {
            context.contentResolver.openOutputStream(uri)?.use { out ->
                FileInputStream(file).use { it.copyTo(out) }
            } ?: throw VideoEditException(500, "存不到这台手机", "save_failed")
            val done = ContentValues()
            done.put(MediaStore.MediaColumns.IS_PENDING, 0)
            context.contentResolver.update(uri, done, null, null)
            return Published(uri.toString(), name)
        } catch (e: Throwable) {
            try {
                context.contentResolver.delete(uri, null, null)
            } catch (_: Throwable) {
            }
            if (e is VideoEditException) throw e
            throw VideoEditException(500, "存不到这台手机", "save_failed")
        }
    }

    private fun emitDone(
        requestId: String,
        published: Published,
        clips: List<Clip>,
        req: VideoEditRequest,
    ) {
        val body =
            JSONObject()
                .put("event", "done")
                .put("phase", "done")
                .put("requestId", requestId)
                .put("uri", published.uri)
                .put("name", published.name)
                .put("mime", "video/mp4")
                .put("op", req.op)
        val meta = VideoEditLayout.outputMeta(
            req.op,
            clips.map {
                VideoEditLayout.ClipMeta(it.width, it.height, it.durationUs, it.hasAudio)
            },
            req.startMs,
            req.endMs,
        )
        body.put("width", meta.width)
        body.put("height", meta.height)
        body.put("durationMs", meta.durationMs)
        if (req.op == "sideBySide" && clips.size >= 2) {
            val plan = VideoEditLayout.sideBySide(
                clips[0].width,
                clips[0].height,
                clips[0].durationUs,
                clips[1].width,
                clips[1].height,
                clips[1].durationUs,
                clips[0].hasAudio,
            )
            body.put("graph", JSONObject()
                .put("compositor", plan.graph.compositor)
                .put("leftEffects", JSONArray(plan.graph.leftEffects))
                .put("rightEffects", JSONArray(plan.graph.rightEffects)))
        }
        emit(body)
    }

    private fun emitError(requestId: String, err: ExportException) {
        emit(
            JSONObject()
                .put("event", "error")
                .put("phase", "error")
                .put("requestId", requestId)
                .put("error", "这台手机现在剪不了这段视频")
                .put("code", "encoder_unavailable")
                .put("detail", err.errorCodeName),
        )
    }

    private fun finishCancel(requestId: String) {
        emit(
            JSONObject()
                .put("event", "cancelled")
                .put("phase", "cancelled")
                .put("requestId", requestId)
                .put("cancelled", true),
        )
        clearJob()
    }

    private fun cancelActive() {
        cancelled.set(true)
        try {
            transformer?.cancel()
        } catch (_: Throwable) {
        }
        val id = pending?.requestId
        if (id != null) finishCancel(id) else clearJob()
    }

    private fun clearJob() {
        exportFile?.delete()
        exportFile = null
        pending = null
        transformer = null
        busy.set(false)
    }

    private fun emit(event: JSONObject) {
        onNativeEvent?.invoke(event)
    }

    private data class Pending(
        val requestId: String,
        val req: VideoEditRequest,
        val need: Int,
        val uris: MutableList<Uri> = mutableListOf(),
    )

    private data class Clip(
        val uri: Uri,
        val width: Int,
        val height: Int,
        val durationUs: Long,
        val hasAudio: Boolean,
    )

    private data class Published(val uri: String, val name: String)

    companion object {
        private const val TAG = "VideoEdit"
    }
}

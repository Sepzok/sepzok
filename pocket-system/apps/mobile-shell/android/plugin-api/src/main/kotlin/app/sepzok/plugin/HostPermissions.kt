package app.sepzok.plugin

import android.Manifest
import android.content.pm.PackageManager
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject

/**
 * OS permission groups the host declares for light apps.
 * Runtime dialogs are on demand. Store builds mark a group unavailable when the
 * shipping profile turns that capability off.
 */
object HostPermissions {

    enum class Group(val id: String) {
        NOTIFICATIONS("notifications"),
        CAMERA("camera"),
        MICROPHONE("microphone"),
        LOCATION("location"),
        NEARBY_WIFI("nearby_wifi"),
        /** BLE scan / connect / advertise — not NEARBY_WIFI_DEVICES. */
        BLUETOOTH("bluetooth"),
        MEDIA_IMAGES("media_images"),
        MEDIA_VIDEO("media_video"),
        ACTIVITY("activity"),
        ;

        companion object {
            fun fromId(raw: String): Group? = entries.find { it.id == raw }
        }
    }

    fun listGroupsJson(): JSONArray {
        val arr = JSONArray()
        for (g in Group.entries) {
            arr.put(
                JSONObject()
                    .put("id", g.id)
                    .put("permissions", JSONArray(manifestNames(g))),
            )
        }
        return arr
    }

    fun unavailableOnStore(group: Group, editionOn: (String) -> Boolean): Boolean =
        when (group) {
            Group.LOCATION -> !editionOn("location")
            Group.MEDIA_IMAGES, Group.MEDIA_VIDEO -> !editionOn("gallery.wideRead")
            Group.ACTIVITY -> !editionOn("activity.steps")
            else -> false
        }

    fun groupDeclaredInPackage(session: HostActivitySession, group: Group): Boolean {
        val names = manifestNames(group)
        if (names.isEmpty()) return true
        return names.all { session.isPermissionDeclared(it) }
    }

    fun statusJson(
        session: HostActivitySession,
        group: Group,
        editionOn: (String) -> Boolean,
    ): JSONObject {
        if (!groupDeclaredInPackage(session, group)) {
            return JSONObject()
                .put("group", group.id)
                .put("status", "unavailable")
                .put("permissions", JSONArray())
        }
        if (unavailableOnStore(group, editionOn)) {
            return JSONObject()
                .put("group", group.id)
                .put("status", "unavailable")
                .put("permissions", JSONArray())
        }
        val names = runtimeNames(group)
        if (names.isEmpty()) {
            return JSONObject()
                .put("group", group.id)
                .put("status", "granted")
                .put("permissions", JSONArray())
        }
        var anyDenied = false
        var anyMissing = false
        val detail = JSONArray()
        for (name in names) {
            val granted =
                session.checkSelfPermission(name) == PackageManager.PERMISSION_GRANTED
            if (!granted) anyMissing = true
            detail.put(
                JSONObject()
                    .put("permission", name)
                    .put("granted", granted),
            )
            if (!granted) anyDenied = true
        }
        val status =
            when {
                !anyMissing -> "granted"
                anyDenied -> "prompt"
                else -> "prompt"
            }
        return JSONObject()
            .put("group", group.id)
            .put("status", status)
            .put("permissions", detail)
    }

    fun allStatusJson(session: HostActivitySession, editionOn: (String) -> Boolean): JSONObject {
        val groups = JSONObject()
        for (g in Group.entries) {
            groups.put(g.id, statusJson(session, g, editionOn).getString("status"))
        }
        return JSONObject().put("groups", groups)
    }

    fun manifestNames(group: Group): List<String> =
        when (group) {
            Group.NOTIFICATIONS -> listOf(Manifest.permission.POST_NOTIFICATIONS)
            Group.CAMERA -> listOf(Manifest.permission.CAMERA)
            Group.MICROPHONE -> listOf(Manifest.permission.RECORD_AUDIO)
            Group.LOCATION ->
                listOf(
                    Manifest.permission.ACCESS_COARSE_LOCATION,
                    Manifest.permission.ACCESS_FINE_LOCATION,
                )
            Group.NEARBY_WIFI ->
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    listOf(Manifest.permission.NEARBY_WIFI_DEVICES)
                } else {
                    emptyList()
                }
            Group.BLUETOOTH ->
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    listOf(
                        Manifest.permission.BLUETOOTH_SCAN,
                        Manifest.permission.BLUETOOTH_CONNECT,
                        Manifest.permission.BLUETOOTH_ADVERTISE,
                    )
                } else {
                    emptyList()
                }
            Group.MEDIA_IMAGES ->
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    listOf(Manifest.permission.READ_MEDIA_IMAGES)
                } else {
                    listOf(Manifest.permission.READ_EXTERNAL_STORAGE)
                }
            Group.MEDIA_VIDEO ->
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    listOf(Manifest.permission.READ_MEDIA_VIDEO)
                } else {
                    listOf(Manifest.permission.READ_EXTERNAL_STORAGE)
                }
            Group.ACTIVITY ->
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    listOf(Manifest.permission.ACTIVITY_RECOGNITION)
                } else {
                    emptyList()
                }
        }

    fun runtimeNames(group: Group): List<String> {
        val names = manifestNames(group).toMutableList()
        if (group == Group.NOTIFICATIONS && Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            return emptyList()
        }
        return names.filter { needsRuntimeRequest(it) }
    }

    fun missingRuntime(session: HostActivitySession, group: Group): Array<String> {
        if (!groupDeclaredInPackage(session, group)) return emptyArray()
        return runtimeNames(group)
            .filter { session.isPermissionDeclared(it) }
            .filter {
                session.checkSelfPermission(it) != PackageManager.PERMISSION_GRANTED
            }
            .toTypedArray()
    }

    fun isGroupGranted(session: HostActivitySession, group: Group): Boolean {
        if (!groupDeclaredInPackage(session, group)) return false
        return missingRuntime(session, group).isEmpty()
    }

    /**
     * Outcome after a runtime request dialog.
     * Another prompt is still possible until the system stops showing rationale.
     */
    fun requestOutcome(session: HostActivitySession, group: Group): String {
        if (isGroupGranted(session, group)) return "granted"
        val missing = missingRuntime(session, group)
        val canAskAgain = missing.any { session.shouldShowRequestPermissionRationale(it) }
        return if (canAskAgain) "prompt" else "denied"
    }

    fun groupsForWebResources(resources: Array<String>): Set<Group> {
        val out = linkedSetOf<Group>()
        for (r in resources) {
            when (r) {
                android.webkit.PermissionRequest.RESOURCE_VIDEO_CAPTURE -> out.add(Group.CAMERA)
                android.webkit.PermissionRequest.RESOURCE_AUDIO_CAPTURE -> out.add(Group.MICROPHONE)
            }
        }
        return out
    }

    private fun needsRuntimeRequest(permission: String): Boolean {
        return when (permission) {
            Manifest.permission.INTERNET,
            Manifest.permission.ACCESS_NETWORK_STATE,
            Manifest.permission.ACCESS_WIFI_STATE,
            Manifest.permission.VIBRATE,
            Manifest.permission.RECEIVE_BOOT_COMPLETED,
            -> false
            else -> true
        }
    }
}

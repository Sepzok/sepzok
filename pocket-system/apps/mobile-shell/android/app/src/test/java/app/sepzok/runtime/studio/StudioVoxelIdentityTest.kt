package app.sepzok.runtime.studio

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class StudioVoxelIdentityTest {
    private fun workspace(files: Map<String, String> = emptyMap(), packId: String = ""): StudioWorkspace {
        return StudioWorkspace(
            files = files.toMutableMap(),
            entry = "index.html",
            name = "island",
            description = "",
            tools = emptySet(),
            maxCheckPreview = 3,
            requirePreview = true,
            requireTests = "never",
            workspaceTag = "app",
            packId = packId,
        )
    }

    @Test
    fun overlayContractRequiresCurrentMutateAndLookAt() {
        assertTrue(
            StudioVoxelIdentity.overlaySourceBuildsWorld(
                """(async function () { const world = await sepzok.voxel.current(); await world.placeStamp({}); await world.lookAt({ origin: { x: 0, y: 6, z: 0 } }); })();""",
            ),
        )
        assertFalse(
            StudioVoxelIdentity.overlaySourceBuildsWorld(
                """document.body.innerHTML = "<p class='wz-panel'>HUD</p>";""",
            ),
        )
        assertFalse(
            StudioVoxelIdentity.overlaySourceBuildsWorld(
                """/* sepzok.voxel.current(); world.placeStamp(); world.lookAt(); */""",
            ),
        )
        assertFalse(
            StudioVoxelIdentity.overlaySourceBuildsWorld(
                """const world = await sepzok.voxel.current(); generateIsland(world, 22); world.lookAt({});""",
            ),
        )
    }

    @Test
    fun capabilityOnlyCountsAsVoxelWorkspace() {
        val ws = workspace()
        ws.requestedCapabilitiesJson =
            """[{"connectionId":"sepzok-voxel","capabilities":["world"]}]"""
        assertTrue(StudioVoxelIdentity.isVoxelWorkspace(ws))
        assertTrue(StudioVoxelIdentity.finishGate(ws)?.contains("空白起始世界") == true)
    }

    @Test
    fun worldPvoxAllowsWorldOnlyPreview() {
        val ws = workspace(mapOf("world.pvox" to "x"), "official.voxel")
        assertTrue(StudioVoxelIdentity.allowsWorldOnlyPreview(ws))
        val marker = workspace(mapOf("voxel.json" to "{}"), "official.voxel")
        assertFalse(StudioVoxelIdentity.allowsWorldOnlyPreview(marker))
    }
}

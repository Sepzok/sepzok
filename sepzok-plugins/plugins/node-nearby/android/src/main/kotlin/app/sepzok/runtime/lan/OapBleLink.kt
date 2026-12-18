package app.sepzok.runtime.lan

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattServer
import android.bluetooth.BluetoothGattServerCallback
import android.bluetooth.BluetoothGattService
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.le.AdvertiseCallback
import android.bluetooth.le.AdvertiseData
import android.bluetooth.le.AdvertiseSettings
import android.bluetooth.le.BluetoothLeAdvertiser
import android.bluetooth.le.BluetoothLeScanner
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanFilter
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.os.ParcelUuid
import android.util.Log
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap

/**
 * Dual-role BLE rendezvous for linked discovery / pair.
 * Requires BLUETOOTH_CONNECT / BLUETOOTH_SCAN / BLUETOOTH_ADVERTISE at runtime.
 */
@SuppressLint("MissingPermission")
class OapBleLink(
    private val context: Context,
) {
    @Volatile var available: Boolean = false
        private set

    @Volatile var advertising: Boolean = false
        private set

    /** Radio power only — independent of runtime BLE permission / link start. */
    val adapterEnabled: Boolean
        get() = adapter?.isEnabled == true

    var onPeerIdentity: ((OapBleWire.Identity) -> Unit)? = null
    var onPairOffer: ((OapBleWire.PairOffer) -> Unit)? = null
    var onPairAccept: ((OapBleWire.PairAccept) -> Unit)? = null
    var onOriginPush: ((OapBleWire.Identity) -> Unit)? = null
    var onShareLan: ((OapBleWire.ShareLan) -> Unit)? = null

    private val tag = "OapBleLink"
    private val mgr =
        context.applicationContext.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
    private val adapter: BluetoothAdapter? = mgr?.adapter
    private var advertiser: BluetoothLeAdvertiser? = null
    private var scanner: BluetoothLeScanner? = null
    private var gattServer: BluetoothGattServer? = null
    private var identityBytes: ByteArray = ByteArray(0)
    private val gatts = ConcurrentHashMap<String, BluetoothGatt>()
    private var pendingPairWrite: ByteArray? = null

    private val serviceUuid = UUID.fromString(OapBleWire.SERVICE_UUID)
    private val identityUuid = UUID.fromString(OapBleWire.IDENTITY_CHAR_UUID)
    private val pairUuid = UUID.fromString(OapBleWire.PAIR_CHAR_UUID)

    fun start(identity: OapBleWire.Identity) {
        if (adapter == null || !adapter.isEnabled) {
            available = false
            return
        }
        identityBytes = OapBleWire.encodeIdentity(identity)
        available = true
        try {
            startServer()
            startAdvertise()
            startScan()
        } catch (e: Throwable) {
            Log.w(tag, "ble start failed", e)
            available = false
        }
    }

    fun stop() {
        try {
            scanner?.stopScan(scanCallback)
        } catch (_: Throwable) {
        }
        try {
            advertiser?.stopAdvertising(advertiseCallback)
        } catch (_: Throwable) {
        }
        advertising = false
        for (g in gatts.values) {
            try {
                g.close()
            } catch (_: Throwable) {
            }
        }
        gatts.clear()
        try {
            gattServer?.close()
        } catch (_: Throwable) {
        }
        gattServer = null
    }

    fun updateIdentity(identity: OapBleWire.Identity) {
        identityBytes = OapBleWire.encodeIdentity(identity)
    }

    fun pushOrigins(identity: OapBleWire.Identity) {
        val bytes =
            OapBleWire.encodeOriginPush(
                identity.anonymousId,
                identity.shortCode,
                identity.lanOrigins,
            )
        writePairToAll(bytes)
    }

    fun sendPairOffer(offer: OapBleWire.PairOffer) {
        val bytes = OapBleWire.encodePairOffer(offer)
        pendingPairWrite = bytes
        writePairToAll(bytes)
    }

    fun sendPairAccept(accept: OapBleWire.PairAccept) {
        writePairToAll(OapBleWire.encodePairAccept(accept))
    }

    fun pushShareLan(share: OapBleWire.ShareLan) {
        writePairToAll(OapBleWire.encodeShareLan(share))
    }

    private fun writePairToAll(bytes: ByteArray) {
        for (g in gatts.values) {
            val svc = g.getService(serviceUuid) ?: continue
            val ch = svc.getCharacteristic(pairUuid) ?: continue
            ch.value = bytes
            ch.writeType = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
            g.writeCharacteristic(ch)
        }
        val server = gattServer ?: return
        val svc = server.getService(serviceUuid) ?: return
        val ch = svc.getCharacteristic(pairUuid) ?: return
        ch.value = bytes
        // Notify connected centrals when possible — best effort.
    }

    private fun startServer() {
        val server =
            mgr?.openGattServer(context.applicationContext, serverCallback) ?: return
        gattServer = server
        val service =
            BluetoothGattService(serviceUuid, BluetoothGattService.SERVICE_TYPE_PRIMARY)
        val idChar =
            BluetoothGattCharacteristic(
                identityUuid,
                BluetoothGattCharacteristic.PROPERTY_READ or
                    BluetoothGattCharacteristic.PROPERTY_NOTIFY,
                BluetoothGattCharacteristic.PERMISSION_READ,
            )
        val pairChar =
            BluetoothGattCharacteristic(
                pairUuid,
                BluetoothGattCharacteristic.PROPERTY_WRITE or
                    BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE or
                    BluetoothGattCharacteristic.PROPERTY_NOTIFY,
                BluetoothGattCharacteristic.PERMISSION_WRITE,
            )
        service.addCharacteristic(idChar)
        service.addCharacteristic(pairChar)
        server.clearServices()
        server.addService(service)
    }

    private fun startAdvertise() {
        advertiser = adapter?.bluetoothLeAdvertiser ?: return
        val settings =
            AdvertiseSettings.Builder()
                .setAdvertiseMode(AdvertiseSettings.ADVERTISE_MODE_LOW_LATENCY)
                .setConnectable(true)
                .setTimeout(0)
                .build()
        val data =
            AdvertiseData.Builder()
                .setIncludeDeviceName(false)
                .addServiceUuid(ParcelUuid(serviceUuid))
                .build()
        advertiser?.startAdvertising(settings, data, advertiseCallback)
    }

    private fun startScan() {
        scanner = adapter?.bluetoothLeScanner ?: return
        val filter =
            ScanFilter.Builder().setServiceUuid(ParcelUuid(serviceUuid)).build()
        val settings =
            ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build()
        scanner?.startScan(listOf(filter), settings, scanCallback)
    }

    private fun handlePairBytes(bytes: ByteArray) {
        try {
            onPairOffer?.invoke(OapBleWire.decodePairOffer(bytes))
            return
        } catch (_: Throwable) {
        }
        try {
            onPairAccept?.invoke(OapBleWire.decodePairAccept(bytes))
            return
        } catch (_: Throwable) {
        }
        try {
            onOriginPush?.invoke(OapBleWire.decodeOriginPush(bytes))
            return
        } catch (_: Throwable) {
        }
        try {
            onShareLan?.invoke(OapBleWire.decodeShareLan(bytes))
        } catch (_: Throwable) {
        }
    }

    private val advertiseCallback =
        object : AdvertiseCallback() {
            override fun onStartSuccess(settingsInEffect: AdvertiseSettings) {
                advertising = true
            }

            override fun onStartFailure(errorCode: Int) {
                advertising = false
                Log.w(tag, "advertise fail $errorCode")
            }
        }

    private val scanCallback =
        object : ScanCallback() {
            override fun onScanResult(callbackType: Int, result: ScanResult) {
                val device = result.device ?: return
                val key = device.address ?: return
                if (gatts.containsKey(key)) return
                try {
                    val gatt =
                        device.connectGatt(
                            context.applicationContext,
                            false,
                            gattCallback,
                            BluetoothDevice.TRANSPORT_LE,
                        )
                    gatts[key] = gatt
                } catch (e: Throwable) {
                    Log.w(tag, "connectGatt", e)
                }
            }
        }

    private val gattCallback =
        object : BluetoothGattCallback() {
            override fun onConnectionStateChange(gatt: BluetoothGatt, status: Int, newState: Int) {
                if (newState == BluetoothProfile.STATE_CONNECTED) {
                    gatt.discoverServices()
                } else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                    gatts.remove(gatt.device?.address)
                    gatt.close()
                }
            }

            override fun onServicesDiscovered(gatt: BluetoothGatt, status: Int) {
                val svc = gatt.getService(serviceUuid) ?: return
                val idCh = svc.getCharacteristic(identityUuid)
                if (idCh != null) gatt.readCharacteristic(idCh)
                val pairCh = svc.getCharacteristic(pairUuid)
                if (pairCh != null) {
                    gatt.setCharacteristicNotification(pairCh, true)
                    pendingPairWrite?.let { bytes ->
                        pairCh.value = bytes
                        pairCh.writeType = BluetoothGattCharacteristic.WRITE_TYPE_DEFAULT
                        gatt.writeCharacteristic(pairCh)
                    }
                }
            }

            override fun onCharacteristicRead(
                gatt: BluetoothGatt,
                characteristic: BluetoothGattCharacteristic,
                status: Int,
            ) {
                if (characteristic.uuid == identityUuid) {
                    val v = characteristic.value ?: return
                    try {
                        onPeerIdentity?.invoke(OapBleWire.decodeIdentity(v))
                    } catch (e: Throwable) {
                        Log.w(tag, "identity decode", e)
                    }
                }
            }

            override fun onCharacteristicChanged(
                gatt: BluetoothGatt,
                characteristic: BluetoothGattCharacteristic,
            ) {
                val v = characteristic.value ?: return
                if (characteristic.uuid == pairUuid) handlePairBytes(v)
                if (characteristic.uuid == identityUuid) {
                    try {
                        onPeerIdentity?.invoke(OapBleWire.decodeIdentity(v))
                    } catch (_: Throwable) {
                    }
                }
            }
        }

    private val serverCallback =
        object : BluetoothGattServerCallback() {
            override fun onCharacteristicReadRequest(
                device: BluetoothDevice,
                requestId: Int,
                offset: Int,
                characteristic: BluetoothGattCharacteristic,
            ) {
                if (characteristic.uuid == identityUuid) {
                    gattServer?.sendResponse(
                        device,
                        requestId,
                        BluetoothGatt.GATT_SUCCESS,
                        offset,
                        identityBytes,
                    )
                } else {
                    gattServer?.sendResponse(
                        device,
                        requestId,
                        BluetoothGatt.GATT_FAILURE,
                        offset,
                        null,
                    )
                }
            }

            override fun onCharacteristicWriteRequest(
                device: BluetoothDevice,
                requestId: Int,
                characteristic: BluetoothGattCharacteristic,
                preparedWrite: Boolean,
                responseNeeded: Boolean,
                offset: Int,
                value: ByteArray?,
            ) {
                if (characteristic.uuid == pairUuid && value != null) {
                    handlePairBytes(value)
                }
                if (responseNeeded) {
                    gattServer?.sendResponse(
                        device,
                        requestId,
                        BluetoothGatt.GATT_SUCCESS,
                        offset,
                        value,
                    )
                }
            }
        }
}

import Foundation
#if canImport(CoreBluetooth)
import CoreBluetooth
#endif

/// Dual-role BLE rendezvous (central scan + peripheral advertise).
/// On by default for product owners; set `SEPZOK_BLE_OWNER=0` to disable (tests).
public final class OapBleLink: NSObject, @unchecked Sendable {
  public private(set) var available = false
  public private(set) var poweredOn = false
  public private(set) var advertising = false
  public private(set) var scanning = false

  public var onPeerIdentity: ((OapBleWire.Identity) -> Void)?
  public var onPairOffer: ((OapBleWire.PairOffer) -> Void)?
  public var onPairAccept: ((OapBleWire.PairAccept) -> Void)?
  public var onOriginPush: ((OapBleWire.Identity) -> Void)?
  public var onShareLan: ((OapBleWire.ShareLan) -> Void)?

  private let queue = DispatchQueue(label: "sepzok.oap.ble")
  private var identityPayload = Data()
  private var shortCode = ""
#if canImport(CoreBluetooth)
  private var central: CBCentralManager?
  private var peripheral: CBPeripheralManager?
  private var identityChar: CBMutableCharacteristic?
  private var pairChar: CBMutableCharacteristic?
  private var connectedCentrals: [CBCentral] = []
  private var discovered: [UUID: CBPeripheral] = [:]
  private var pendingPairWrite: Data?
#endif

  public static var ownerEnabled: Bool {
    let raw = ProcessInfo.processInfo.environment["SEPZOK_BLE_OWNER"]?
      .trimmingCharacters(in: .whitespacesAndNewlines)
    if let raw, !raw.isEmpty {
      return raw != "0"
    }
    return true
  }

  /// Wire `discover_mode` with optional transport prefer.
  public static func discoverMode(
    bleAvailable: Bool,
    bleAdvertising: Bool,
    running: Bool,
    transport: String = "ble"
  ) -> String {
    if transport == "lan_multicast" {
      return running ? "lan_multicast" : "scan_only"
    }
    if bleAvailable && bleAdvertising { return "ble" }
    if running { return "lan_multicast" }
    return "scan_only"
  }

  public override init() {
    super.init()
  }

  public func start(identity: OapBleWire.Identity) {
    guard Self.ownerEnabled else {
      available = false
      return
    }
#if canImport(CoreBluetooth)
    shortCode = identity.shortCode
    if let data = try? OapBleWire.encodeIdentity(identity) {
      identityPayload = data
    }
    queue.async { [weak self] in
      guard let self else { return }
      if self.central == nil {
        self.central = CBCentralManager(delegate: self, queue: self.queue)
      }
      if self.peripheral == nil {
        self.peripheral = CBPeripheralManager(delegate: self, queue: self.queue)
      }
    }
#else
    available = false
#endif
  }

  public func stop() {
#if canImport(CoreBluetooth)
    queue.async { [weak self] in
      guard let self else { return }
      self.central?.stopScan()
      self.scanning = false
      if let p = self.peripheral, p.isAdvertising {
        p.stopAdvertising()
      }
      self.advertising = false
      self.discovered.removeAll()
      self.connectedCentrals.removeAll()
    }
#endif
  }

  public func updateIdentity(_ identity: OapBleWire.Identity) {
    shortCode = identity.shortCode
    if let data = try? OapBleWire.encodeIdentity(identity) {
      identityPayload = data
    }
#if canImport(CoreBluetooth)
    queue.async { [weak self] in
      guard let self, let char = self.identityChar, let mgr = self.peripheral else { return }
      // Dynamic notify/read only — never cache value on a .notify characteristic.
      if !self.connectedCentrals.isEmpty {
        mgr.updateValue(self.identityPayload, for: char, onSubscribedCentrals: nil)
      }
    }
#endif
  }

  public func pushOrigins(_ identity: OapBleWire.Identity) {
    guard let data = try? OapBleWire.encodeOriginPush(
      anonymousId: identity.anonymousId,
      shortCode: identity.shortCode,
      lanOrigins: identity.lanOrigins
    ) else { return }
#if canImport(CoreBluetooth)
    queue.async { [weak self] in
      guard let self, let char = self.pairChar, let mgr = self.peripheral else { return }
      _ = mgr.updateValue(data, for: char, onSubscribedCentrals: nil)
      for (_, peer) in self.discovered {
        if let c = peer.services?
          .flatMap({ $0.characteristics ?? [] })
          .first(where: { $0.uuid == CBUUID(string: OapBleWire.pairCharUUID) })
        {
          peer.writeValue(data, for: c, type: .withResponse)
        }
      }
    }
#endif
  }

  public func sendPairOffer(_ offer: OapBleWire.PairOffer) throws {
    let data = try OapBleWire.encodePairOffer(offer)
#if canImport(CoreBluetooth)
    queue.async { [weak self] in
      guard let self else { return }
      self.pendingPairWrite = data
      self.writePairToDiscovered(data)
    }
#else
    throw ReplicaError.message("ble unavailable")
#endif
  }

  public func sendPairAccept(_ accept: OapBleWire.PairAccept) throws {
    let data = try OapBleWire.encodePairAccept(accept)
#if canImport(CoreBluetooth)
    queue.async { [weak self] in
      self?.writePairToDiscovered(data)
    }
#else
    throw ReplicaError.message("ble unavailable")
#endif
  }

  public func pushShareLan(_ share: OapBleWire.ShareLan) {
    guard let data = try? OapBleWire.encodeShareLan(share) else { return }
#if canImport(CoreBluetooth)
    queue.async { [weak self] in
      self?.writePairToDiscovered(data)
    }
#endif
  }

#if canImport(CoreBluetooth)
  private func writePairToDiscovered(_ data: Data) {
    for (_, peer) in discovered {
      guard let svc = peer.services?.first(where: {
        $0.uuid == CBUUID(string: OapBleWire.serviceUUID)
      }),
        let char = svc.characteristics?.first(where: {
          $0.uuid == CBUUID(string: OapBleWire.pairCharUUID)
        })
      else { continue }
      peer.writeValue(data, for: char, type: .withResponse)
    }
    if let char = pairChar, let mgr = peripheral, !connectedCentrals.isEmpty {
      _ = mgr.updateValue(data, for: char, onSubscribedCentrals: nil)
    }
  }

  private func startScanIfReady() {
    guard let c = central, c.state == .poweredOn else { return }
    scanning = true
    c.scanForPeripherals(
      withServices: [CBUUID(string: OapBleWire.serviceUUID)],
      options: [CBCentralManagerScanOptionAllowDuplicatesKey: false]
    )
  }

  private func startAdvertiseIfReady() {
    guard let p = peripheral, p.state == .poweredOn else { return }
    let service = CBMutableService(type: CBUUID(string: OapBleWire.serviceUUID), primary: true)
    // value must stay nil when properties include .notify — CoreBluetooth crashes
    // with "Characteristics with cached values must be read-only" otherwise.
    // Identity bytes are served from identityPayload in didReceiveRead / updateValue.
    let idChar = CBMutableCharacteristic(
      type: CBUUID(string: OapBleWire.identityCharUUID),
      properties: [.read, .notify],
      value: nil,
      permissions: [.readable]
    )
    let pChar = CBMutableCharacteristic(
      type: CBUUID(string: OapBleWire.pairCharUUID),
      properties: [.write, .writeWithoutResponse, .notify],
      value: nil,
      permissions: [.writeable]
    )
    identityChar = idChar
    pairChar = pChar
    service.characteristics = [idChar, pChar]
    p.removeAllServices()
    p.add(service)
  }
#endif
}

#if canImport(CoreBluetooth)
extension OapBleLink: CBCentralManagerDelegate, CBPeripheralDelegate, CBPeripheralManagerDelegate {
  public func centralManagerDidUpdateState(_ central: CBCentralManager) {
    poweredOn = central.state == .poweredOn
    available = poweredOn
    if poweredOn { startScanIfReady() }
  }

  public func peripheralManagerDidUpdateState(_ peripheral: CBPeripheralManager) {
    poweredOn = peripheral.state == .poweredOn || poweredOn
    available = peripheral.state == .poweredOn || available
    if peripheral.state == .poweredOn { startAdvertiseIfReady() }
  }

  public func peripheralManager(
    _ peripheral: CBPeripheralManager,
    didAdd service: CBService,
    error: Error?
  ) {
    guard error == nil else { return }
    let mfg = OapBleWire.encodeAdvertShortCode(shortCode)
    peripheral.startAdvertising([
      CBAdvertisementDataServiceUUIDsKey: [CBUUID(string: OapBleWire.serviceUUID)],
      CBAdvertisementDataManufacturerDataKey: mfg,
    ])
    advertising = true
  }

  public func peripheralManager(
    _ peripheral: CBPeripheralManager,
    didReceiveRead request: CBATTRequest
  ) {
    if request.characteristic.uuid == CBUUID(string: OapBleWire.identityCharUUID) {
      request.value = identityPayload
      peripheral.respond(to: request, withResult: .success)
    } else {
      peripheral.respond(to: request, withResult: .requestNotSupported)
    }
  }

  public func peripheralManager(
    _ peripheral: CBPeripheralManager,
    didReceiveWrite requests: [CBATTRequest]
  ) {
    for req in requests {
      guard let data = req.value else { continue }
      handleIncomingPairData(data)
      peripheral.respond(to: req, withResult: .success)
    }
  }

  public func peripheralManager(
    _ peripheral: CBPeripheralManager,
    central: CBCentral,
    didSubscribeTo characteristic: CBCharacteristic
  ) {
    if !connectedCentrals.contains(where: { $0.identifier == central.identifier }) {
      connectedCentrals.append(central)
    }
  }

  public func centralManager(
    _ central: CBCentralManager,
    didDiscover peripheral: CBPeripheral,
    advertisementData: [String: Any],
    rssi RSSI: NSNumber
  ) {
    discovered[peripheral.identifier] = peripheral
    peripheral.delegate = self
    if peripheral.state == .disconnected {
      central.connect(peripheral, options: nil)
    }
  }

  public func centralManager(_ central: CBCentralManager, didConnect peripheral: CBPeripheral) {
    peripheral.discoverServices([CBUUID(string: OapBleWire.serviceUUID)])
  }

  public func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: Error?) {
    guard let services = peripheral.services else { return }
    for s in services where s.uuid == CBUUID(string: OapBleWire.serviceUUID) {
      peripheral.discoverCharacteristics(
        [
          CBUUID(string: OapBleWire.identityCharUUID),
          CBUUID(string: OapBleWire.pairCharUUID),
        ],
        for: s
      )
    }
  }

  public func peripheral(
    _ peripheral: CBPeripheral,
    didDiscoverCharacteristicsFor service: CBService,
    error: Error?
  ) {
    for c in service.characteristics ?? [] {
      if c.uuid == CBUUID(string: OapBleWire.identityCharUUID) {
        peripheral.readValue(for: c)
        peripheral.setNotifyValue(true, for: c)
      } else if c.uuid == CBUUID(string: OapBleWire.pairCharUUID) {
        peripheral.setNotifyValue(true, for: c)
        if let pending = pendingPairWrite {
          peripheral.writeValue(pending, for: c, type: .withResponse)
        }
      }
    }
  }

  public func peripheral(
    _ peripheral: CBPeripheral,
    didUpdateValueFor characteristic: CBCharacteristic,
    error: Error?
  ) {
    guard let data = characteristic.value else { return }
    if characteristic.uuid == CBUUID(string: OapBleWire.identityCharUUID) {
      if let id = try? OapBleWire.decodeIdentity(data) {
        DispatchQueue.main.async { self.onPeerIdentity?(id) }
      }
    } else if characteristic.uuid == CBUUID(string: OapBleWire.pairCharUUID) {
      handleIncomingPairData(data)
    }
  }

  private func handleIncomingPairData(_ data: Data) {
    if let offer = try? OapBleWire.decodePairOffer(data) {
      DispatchQueue.main.async { self.onPairOffer?(offer) }
      return
    }
    if let accept = try? OapBleWire.decodePairAccept(data) {
      DispatchQueue.main.async { self.onPairAccept?(accept) }
      return
    }
    if let push = try? OapBleWire.decodeOriginPush(data) {
      DispatchQueue.main.async { self.onOriginPush?(push) }
      return
    }
    if let share = try? OapBleWire.decodeShareLan(data) {
      DispatchQueue.main.async { self.onShareLan?(share) }
    }
  }
}
#endif

import Darwin
import Foundation

/// Process + device memory snapshot for on-device diagnostics (Android `memoryInfo` shape).
public enum MemoryInfoCore {
  public static func json() -> String {
    var physFootprintMb = -1
    var info = task_vm_info_data_t()
    var count = mach_msg_type_number_t(
      MemoryLayout<task_vm_info_data_t>.size / MemoryLayout<natural_t>.size
    )
    let kr = withUnsafeMutablePointer(to: &info) { ptr -> kern_return_t in
      ptr.withMemoryRebound(to: integer_t.self, capacity: Int(count)) { rebound in
        task_info(mach_task_self_, task_flavor_t(TASK_VM_INFO), rebound, &count)
      }
    }
    if kr == KERN_SUCCESS {
      physFootprintMb = Int(info.phys_footprint / (1024 * 1024))
    }

    var totalMb = -1
    var availMb = -1
    let total = ProcessInfo.processInfo.physicalMemory
    if total > 0 {
      totalMb = Int(total / (1024 * 1024))
    }
    var pageSize: vm_size_t = 0
    host_page_size(mach_host_self(), &pageSize)
    var stats = vm_statistics64()
    var countStats = mach_msg_type_number_t(
      MemoryLayout<vm_statistics64>.size / MemoryLayout<integer_t>.size
    )
    let statsKr = withUnsafeMutablePointer(to: &stats) { ptr -> kern_return_t in
      ptr.withMemoryRebound(to: integer_t.self, capacity: Int(countStats)) { rebound in
        host_statistics64(mach_host_self(), HOST_VM_INFO64, rebound, &countStats)
      }
    }
    if statsKr == KERN_SUCCESS, pageSize > 0 {
      let freeBytes = UInt64(stats.free_count) * UInt64(pageSize)
      availMb = Int(freeBytes / (1024 * 1024))
    }

    return PocketJSON.stringify([
      "pssMB": physFootprintMb,
      "availMB": availMb,
      "totalMB": totalMb,
      "thresholdMB": -1,
      "lowMem": availMb >= 0 && availMb < 128 ? 1 : 0,
      "javaUsedMB": -1,
      "javaMaxMB": -1,
      "studioHotFileCount": 0,
      "studioHotFileChars": 0,
    ])
  }
}

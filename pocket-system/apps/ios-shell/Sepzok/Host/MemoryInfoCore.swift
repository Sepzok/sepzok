import Darwin
import Foundation
import os

/// Process + device memory snapshot for on-device diagnostics (Android `memoryInfo` shape).
enum MemoryInfoCore {
    static func json() -> String {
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
        let avail = os_proc_available_memory()
        if avail > 0 {
            availMb = Int(avail / (1024 * 1024))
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

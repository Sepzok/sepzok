import Foundation

/// One-way read of a leftover slot name. Not a gate.
public enum SlotAlias {
  public static func rewriteHostCapabilitySlot(_ slot: String) -> String {
    slot == "slm.chat" ? "chat.reply" : slot
  }
}

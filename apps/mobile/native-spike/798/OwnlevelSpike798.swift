// Spike #798 (F2.0). Dev only, opt-in at prebuild time: see README.md in this folder.
//
// Every native entry point ends here, and all this does is hand one fixed URL to the app's own URL
// handling, exactly as if iOS had opened it. From that point on F2.1 decides: allowlist, session,
// destination (src/integrations). No token, no network, no storage, no writes.
import UIKit

enum OwnlevelSpike798 {
  static let devBundleIdentifier = "fit.ownlevel.app.dev"
  static let quickActionType = "fit.ownlevel.app.dev.food-log"
  static let foodLog = URL(string: "ownlevel-dev://i/food.log")!

  @MainActor
  @discardableResult
  static func openFoodLog() -> Bool {
    guard Bundle.main.bundleIdentifier == devBundleIdentifier,
      let delegate = UIApplication.shared.delegate else {
      return false
    }
    // Same method the scene delegate calls for a deep link. expo-linking keeps the URL as the initial
    // one if JS has not booted yet, and RCTLinkingManager announces it if JS is already listening.
    _ = delegate.application?(UIApplication.shared, open: foodLog, options: [:])
    return true
  }

  @MainActor
  static func handle(_ shortcutItem: UIApplicationShortcutItem) -> Bool {
    guard shortcutItem.type == quickActionType else {
      return false
    }
    return openFoodLog()
  }
}

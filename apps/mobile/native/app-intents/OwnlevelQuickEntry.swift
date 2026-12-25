// F2.2b. See README.md in this folder.
//
// Every native entry point ends here, and all this does is hand one fixed URL to the app's own URL
// handling, exactly as if iOS had opened it. From that point on F2.1 decides: allowlist, session,
// destination (src/integrations). No token, no network, no storage, no writes.
import UIKit

enum OwnlevelQuickEntry {
  // The two variants in src/config/ios-variant.js. Any other bundle ID opens nothing.
  static var foodLog: URL? {
    switch Bundle.main.bundleIdentifier {
    case "fit.ownlevel.app.daily": return URL(string: "ownlevel-daily://i/food.log")
    case "fit.ownlevel.app.dev": return URL(string: "ownlevel-dev://i/food.log")
    default: return nil
    }
  }

  @MainActor
  @discardableResult
  static func openFoodLog() -> Bool {
    guard let url = foodLog, let delegate = UIApplication.shared.delegate else {
      return false
    }
    // Same method the scene delegate calls for a deep link. expo-linking keeps the URL as the initial
    // one if JS has not booted yet, and RCTLinkingManager announces it if JS is already listening.
    _ = delegate.application?(UIApplication.shared, open: url, options: [:])
    return true
  }

  @MainActor
  static func handle(_ shortcutItem: UIApplicationShortcutItem) -> Bool {
    // Info.plist declares it as $(PRODUCT_BUNDLE_IDENTIFIER).food-log.
    guard let id = Bundle.main.bundleIdentifier, shortcutItem.type == "\(id).food-log" else {
      return false
    }
    return openFoodLog()
  }
}

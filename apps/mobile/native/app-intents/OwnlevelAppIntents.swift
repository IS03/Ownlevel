// F2.2b. One navigation intent and its App Shortcut. No parameters, no result data.
import AppIntents

struct FoodLogIntent: AppIntent {
  static var title: LocalizedStringResource = "Registrar comida"
  static var description = IntentDescription("Abre OWNLEVEL para registrar una comida.")
  static var openAppWhenRun: Bool = true
  static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

  @MainActor
  func perform() async throws -> some IntentResult {
    // Opening the screen is the whole action: nothing is logged.
    OwnlevelQuickEntry.openFoodLog()
    return .result()
  }
}

struct OwnlevelShortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: FoodLogIntent(),
      phrases: [
        "Registrar comida en \(.applicationName)",
        "Anotar comida en \(.applicationName)",
      ],
      shortTitle: "Registrar comida",
      systemImageName: "fork.knife"
    )
  }
}

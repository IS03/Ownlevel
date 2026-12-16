// Spike #798 (F2.0). One navigation intent and its App Shortcut. No parameters, no result data.
import AppIntents

struct OwnlevelSpike798FoodLogIntent: AppIntent {
  static var title: LocalizedStringResource = "Registrar comida"
  static var description = IntentDescription("Abre OWNLEVEL para registrar una comida.")
  static var openAppWhenRun: Bool = true
  static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

  @MainActor
  func perform() async throws -> some IntentResult {
    // Opening the screen is the whole action: nothing is logged.
    OwnlevelSpike798.openFoodLog()
    return .result()
  }
}

struct OwnlevelSpike798Shortcuts: AppShortcutsProvider {
  static var appShortcuts: [AppShortcut] {
    AppShortcut(
      intent: OwnlevelSpike798FoodLogIntent(),
      phrases: [
        "Registrar comida en \(.applicationName)",
        "Anotar comida en \(.applicationName)",
      ],
      shortTitle: "Registrar comida",
      systemImageName: "fork.knife"
    )
  }
}

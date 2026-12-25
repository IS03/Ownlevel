// F2.2b: adds one App Intent, its App Shortcut and one icon quick action to the generated project.
// Always included (app.config.js); Daily is derived from that project by scripts/ios-daily.mjs. See README.md in this folder.
const fs = require('node:fs');
const path = require('node:path');
const { IOSConfig, withAppDelegate, withInfoPlist, withXcodeProject } = require('expo/config-plugins');

const sources = ['OwnlevelQuickEntry.swift', 'OwnlevelAppIntents.swift'];
const anchor = '  // Linking API';
const override = `  // F2.2b: icon quick action. Anything that is not ours keeps Expo's handling.
  public override func application(
    _ application: UIApplication,
    performActionFor shortcutItem: UIApplicationShortcutItem,
    completionHandler: @escaping (Bool) -> Void
  ) {
    if OwnlevelQuickEntry.handle(shortcutItem) {
      completionHandler(true)
      return
    }
    super.application(application, performActionFor: shortcutItem, completionHandler: completionHandler)
  }

`;

const withAppIntents = config => {
  config = withInfoPlist(config, mod => {
    mod.modResults.UIApplicationShortcutItems = [{
      // Xcode expands it, so each variant gets its own.
      UIApplicationShortcutItemType: '$(PRODUCT_BUNDLE_IDENTIFIER).food-log',
      UIApplicationShortcutItemTitle: 'Registrar comida',
      UIApplicationShortcutItemIconSymbolName: 'fork.knife',
    }];
    return mod;
  });
  config = withAppDelegate(config, mod => {
    const { contents } = mod.modResults;
    if (contents.includes(override)) return mod;
    if (contents.split(anchor).length !== 2) throw new Error('App Intents: AppDelegate.swift no longer matches the expected template.');
    mod.modResults.contents = contents.replace(anchor, () => override + anchor);
    return mod;
  });
  return withXcodeProject(config, mod => {
    const { projectName, platformProjectRoot } = mod.modRequest;
    const target = mod.modResults.getFirstTarget();
    if (target.firstTarget.name.replaceAll('"', '') !== projectName) throw new Error('App Intents: the first target is not the app target.');
    for (const file of sources) {
      fs.copyFileSync(path.join(__dirname, file), path.join(platformProjectRoot, projectName, file));
      mod.modResults = IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
        filepath: `${projectName}/${file}`, groupName: projectName, project: mod.modResults, targetUuid: target.uuid,
      });
    }
    return mod;
  });
};

module.exports = withAppIntents;
module.exports.sources = sources;

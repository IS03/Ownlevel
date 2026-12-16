// Spike #798 (F2.0): adds one App Intent, its App Shortcut and one icon quick action to the generated Dev project.
// app.config.js includes this plugin only when OWNLEVEL_IOS_SPIKE_798=1. See README.md in this folder.
const fs = require('node:fs');
const path = require('node:path');
const { IOSConfig, withAppDelegate, withInfoPlist, withXcodeProject } = require('expo/config-plugins');

const sources = ['OwnlevelSpike798.swift', 'OwnlevelSpike798Intents.swift'];
const anchor = '  // Linking API';
const override = `  // Spike #798: icon quick action. Anything that is not ours keeps Expo's handling.
  public override func application(
    _ application: UIApplication,
    performActionFor shortcutItem: UIApplicationShortcutItem,
    completionHandler: @escaping (Bool) -> Void
  ) {
    if OwnlevelSpike798.handle(shortcutItem) {
      completionHandler(true)
      return
    }
    super.application(application, performActionFor: shortcutItem, completionHandler: completionHandler)
  }

`;

module.exports = config => {
  config = withInfoPlist(config, mod => {
    mod.modResults.UIApplicationShortcutItems = [{
      UIApplicationShortcutItemType: 'fit.ownlevel.app.dev.food-log',
      UIApplicationShortcutItemTitle: 'Registrar comida',
      UIApplicationShortcutItemIconSymbolName: 'fork.knife',
    }];
    return mod;
  });
  config = withAppDelegate(config, mod => {
    const { contents } = mod.modResults;
    if (contents.includes(override)) return mod;
    if (contents.split(anchor).length !== 2) throw new Error('Spike #798: AppDelegate.swift no longer matches the expected template.');
    mod.modResults.contents = contents.replace(anchor, () => override + anchor);
    return mod;
  });
  return withXcodeProject(config, mod => {
    const { projectName, platformProjectRoot } = mod.modRequest;
    const target = mod.modResults.getFirstTarget();
    if (target.firstTarget.name.replaceAll('"', '') !== projectName) throw new Error('Spike #798: the first target is not the app target.');
    for (const file of sources) {
      fs.copyFileSync(path.join(__dirname, file), path.join(platformProjectRoot, projectName, file));
      mod.modResults = IOSConfig.XcodeUtils.addBuildSourceFileToGroup({
        filepath: `${projectName}/${file}`, groupName: projectName, project: mod.modResults, targetUuid: target.uuid,
      });
    }
    return mod;
  });
};

// The app is free and not signed with a paid Apple Developer ID.
// Apple Silicon Macs still need some signature to run an app, so we add a
// free "ad-hoc" one here, right after packing and before the .dmg is made.
const { execFileSync } = require('child_process');
const path = require('path');

exports.default = async function adhocSign(context) {
  if (context.electronPlatformName !== 'darwin') return;
  const appPath = path.join(context.appOutDir, `${context.packager.appInfo.productFilename}.app`);
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', appPath], { stdio: 'inherit' });
};

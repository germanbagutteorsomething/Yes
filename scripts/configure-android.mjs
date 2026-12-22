import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ANDROID_DIR = path.join(ROOT, 'android');
const APP_DIR = path.join(ANDROID_DIR, 'app');
const GRADLE_PATH = path.join(APP_DIR, 'build.gradle');
const MANIFEST_PATH = path.join(APP_DIR, 'src', 'main', 'AndroidManifest.xml');
const RES_DIR = path.join(APP_DIR, 'src', 'main', 'res');
const PACKAGE_JSON_PATH = path.join(ROOT, 'package.json');

const ICON_SRC_STANDARD = path.join(ROOT, 'public', 'pwa-512x512.png');
const ICON_SRC_MASKABLE = path.join(ROOT, 'public', 'pwa-maskable-512x512.png');
const ADAPTIVE_BG_COLOR = '#1C1917';
const REQUIRED_CONFIG_CHANGES =
  'orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode|navigation';

function readPackageVersion() {
  try {
    const pkg = JSON.parse(fs.readFileSync(PACKAGE_JSON_PATH, 'utf8'));
    if (typeof pkg.version === 'string' && pkg.version.trim().length > 0) {
      return pkg.version.trim();
    }
  } catch {
    // Fallback below
  }
  return '1.0.0';
}

function resolveVersionName() {
  const raw =
    process.env.ANDROID_VERSION_NAME ||
    process.env.GITHUB_REF_NAME ||
    readPackageVersion();
  const cleaned = raw
    .trim()
    .replace(/^[vV]+/, '')
    .replace(/[^0-9A-Za-z._-]/g, '-');
  return cleaned || '1.0.0';
}

function resolveVersionCode() {
  const candidates = [process.env.ANDROID_VERSION_CODE, process.env.GITHUB_RUN_NUMBER];
  for (const candidate of candidates) {
    if (!candidate) continue;
    const parsed = Number.parseInt(candidate, 10);
    if (Number.isFinite(parsed) && parsed >= 1) {
      return Math.min(parsed, 2_100_000_000);
    }
  }
  return 1;
}

function patchBuildGradle(versionCode, versionName) {
  if (!fs.existsSync(GRADLE_PATH)) {
    throw new Error(`Missing Android Gradle file: ${GRADLE_PATH}`);
  }
  let gradle = fs.readFileSync(GRADLE_PATH, 'utf8');

  gradle = gradle.replace(/(\bversionCode\s+)\d+/, `$1${versionCode}`);
  gradle = gradle.replace(/(\bversionName\s+)(["'])[^"']*\2/, `$1"${versionName}"`);

  const keystorePath = process.env.ANDROID_KEYSTORE_PATH?.trim() || '';
  const keystorePassword = process.env.ANDROID_KEYSTORE_PASSWORD || '';
  const keyAlias = process.env.ANDROID_KEY_ALIAS?.trim() || '';
  const keyPassword = process.env.ANDROID_KEY_PASSWORD || '';
  const hasSigning =
    keystorePath.length > 0 &&
    fs.existsSync(keystorePath) &&
    keystorePassword.length > 0 &&
    keyAlias.length > 0 &&
    keyPassword.length > 0;

  if (hasSigning) {
    if (!/\bsigningConfigs\s*\{/.test(gradle)) {
      const signingBlock = [
        '    signingConfigs {',
        '        release {',
        '            def ksPath = System.getenv("ANDROID_KEYSTORE_PATH")',
        '            if (ksPath != null && !ksPath.isEmpty()) {',
        '                storeFile file(ksPath)',
        '                storePassword System.getenv("ANDROID_KEYSTORE_PASSWORD")',
        '                keyAlias System.getenv("ANDROID_KEY_ALIAS")',
        '                keyPassword System.getenv("ANDROID_KEY_PASSWORD")',
        '            }',
        '        }',
        '    }',
        '',
        '    buildTypes {',
      ].join('\n');

      if (/^\s*buildTypes\s*\{/m.test(gradle)) {
        gradle = gradle.replace(/^\s*buildTypes\s*\{/m, signingBlock);
      } else {
        throw new Error('Could not locate buildTypes block in android/app/build.gradle');
      }
    }

    const releaseMatch = gradle.match(/(buildTypes\s*\{[\s\S]*?\brelease\s*\{)([\s\S]*?\})/);
    if (releaseMatch && !/\bsigningConfig\b/.test(releaseMatch[2])) {
      gradle = gradle.replace(
        /(buildTypes\s*\{[\s\S]*?\brelease\s*\{)/,
        '$1\n            signingConfig signingConfigs.release'
      );
    }
    console.log('[configure-android] Release signingConfig wired via environment variables.');
  } else {
    console.log('[configure-android] No release keystore provided; keeping default debug signing.');
  }

  fs.writeFileSync(GRADLE_PATH, gradle, 'utf8');
  console.log(
    `[configure-android] Updated build.gradle -> versionName=${versionName}, versionCode=${versionCode}`
  );
}

function setXmlAttribute(tag, attrName, attrValue) {
  const attrRegex = new RegExp(`\\b${attrName}\\s*=\\s*"[^"]*"`);
  if (attrRegex.test(tag)) {
    return tag.replace(attrRegex, `${attrName}="${attrValue}"`);
  }
  return tag.replace(/\/?>$/, (ending) => ` ${attrName}="${attrValue}"${ending}`);
}

function patchAndroidManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    throw new Error(`Missing AndroidManifest.xml: ${MANIFEST_PATH}`);
  }
  let manifest = fs.readFileSync(MANIFEST_PATH, 'utf8');

  // Ensure required network permissions exist.
  for (const perm of [
    'android.permission.INTERNET',
    'android.permission.ACCESS_NETWORK_STATE',
  ]) {
    if (!manifest.includes(perm)) {
      manifest = manifest.replace(
        '<application',
        `    <uses-permission android:name="${perm}" />\n\n    <application`
      );
    }
  }

  // Ensure hardware acceleration (WebGL) and strict HTTPS (no cleartext traffic).
  manifest = manifest.replace(/<application\b[\s\S]*?>/, (appTag) => {
    let updated = setXmlAttribute(appTag, 'android:hardwareAccelerated', 'true');
    updated = setXmlAttribute(updated, 'android:usesCleartextTraffic', 'false');
    return updated;
  });

  // Prevent rotation / keyboard / theme changes from reloading active matches.
  let patchedMainActivity = false;
  manifest = manifest.replace(/<activity\b[\s\S]*?>/g, (activityTag) => {
    if (patchedMainActivity) return activityTag;
    if (/MainActivity/.test(activityTag)) {
      patchedMainActivity = true;
      return setXmlAttribute(activityTag, 'android:configChanges', REQUIRED_CONFIG_CHANGES);
    }
    return activityTag;
  });
  if (!patchedMainActivity) {
    manifest = manifest.replace(/<activity\b[\s\S]*?>/, (activityTag) =>
      setXmlAttribute(activityTag, 'android:configChanges', REQUIRED_CONFIG_CHANGES)
    );
  }

  fs.writeFileSync(MANIFEST_PATH, manifest, 'utf8');
  console.log('[configure-android] Updated AndroidManifest.xml permissions, WebGL, and configChanges.');
}

function commandExists(cmd, args = ['--version']) {
  try {
    execFileSync(cmd, args, { stdio: 'ignore' });
    return true;
  } catch {
    return false;
  }
}

function detectResizer() {
  if (commandExists('magick', ['-version'])) return 'magick';
  if (commandExists('convert', ['-version'])) return 'convert';
  if (commandExists('python3', ['-c', 'from PIL import Image'])) return 'python3-pil';
  return 'copy';
}

function resizePng(resizer, srcPath, dstPath, sizePx) {
  fs.mkdirSync(path.dirname(dstPath), { recursive: true });
  if (resizer === 'magick') {
    execFileSync('magick', [srcPath, '-resize', `${sizePx}x${sizePx}!`, dstPath]);
    return;
  }
  if (resizer === 'convert') {
    execFileSync('convert', [srcPath, '-resize', `${sizePx}x${sizePx}!`, dstPath]);
    return;
  }
  if (resizer === 'python3-pil') {
    const pyScript = [
      'import sys',
      'from PIL import Image',
      'src, dst, sz = sys.argv[1], sys.argv[2], int(sys.argv[3])',
      'img = Image.open(src).convert("RGBA")',
      'img = img.resize((sz, sz), Image.Resampling.LANCZOS)',
      'img.save(dst, "PNG")',
    ].join('\n');
    execFileSync('python3', ['-c', pyScript, srcPath, dstPath, String(sizePx)]);
    return;
  }
  fs.copyFileSync(srcPath, dstPath);
}

function generateLauncherIcons() {
  const hasStandard = fs.existsSync(ICON_SRC_STANDARD);
  const hasMaskable = fs.existsSync(ICON_SRC_MASKABLE);
  if (!hasStandard && !hasMaskable) {
    console.warn('[configure-android] Source PWA icons not found; skipping icon generation.');
    return;
  }

  const standardSrc = hasStandard ? ICON_SRC_STANDARD : ICON_SRC_MASKABLE;
  const foregroundSrc = hasMaskable ? ICON_SRC_MASKABLE : ICON_SRC_STANDARD;
  const resizer = detectResizer();

  const densities = [
    { dir: 'mipmap-mdpi', launcher: 48, foreground: 108 },
    { dir: 'mipmap-hdpi', launcher: 72, foreground: 162 },
    { dir: 'mipmap-xhdpi', launcher: 96, foreground: 216 },
    { dir: 'mipmap-xxhdpi', launcher: 144, foreground: 324 },
    { dir: 'mipmap-xxxhdpi', launcher: 192, foreground: 432 },
  ];

  for (const density of densities) {
    const targetDir = path.join(RES_DIR, density.dir);
    resizePng(resizer, standardSrc, path.join(targetDir, 'ic_launcher.png'), density.launcher);
    resizePng(
      resizer,
      standardSrc,
      path.join(targetDir, 'ic_launcher_round.png'),
      density.launcher
    );
    resizePng(
      resizer,
      foregroundSrc,
      path.join(targetDir, 'ic_launcher_foreground.png'),
      density.foreground
    );
  }

  const bgPath = path.join(RES_DIR, 'values', 'ic_launcher_background.xml');
  fs.mkdirSync(path.dirname(bgPath), { recursive: true });
  const bgXml = [
    '<?xml version="1.0" encoding="utf-8"?>',
    '<resources>',
    `    <color name="ic_launcher_background">${ADAPTIVE_BG_COLOR}</color>`,
    '</resources>',
    '',
  ].join('\n');
  fs.writeFileSync(bgPath, bgXml, 'utf8');

  console.log(
    `[configure-android] Generated SquareEight launcher icons across 5 densities (resizer=${resizer}, bg=${ADAPTIVE_BG_COLOR}).`
  );
}

function main() {
  if (!fs.existsSync(ANDROID_DIR)) {
    throw new Error('Android project directory does not exist. Run "npx cap add android" first.');
  }
  const versionName = resolveVersionName();
  const versionCode = resolveVersionCode();
  patchBuildGradle(versionCode, versionName);
  patchAndroidManifest();
  generateLauncherIcons();
}

main();

const fs = require('fs');
const path = require('path');
const {
  withAndroidManifest,
  withAppBuildGradle,
  withMainApplication,
  withDangerousMod,
  AndroidConfig,
} = require('@expo/config-plugins');

const SMS_RECEIVER_NAME = '.sms.SmsBroadcastReceiver';
const WORK_DEP = 'implementation("androidx.work:work-runtime-ktx:2.9.1")';
const CRYPTO_DEP = 'implementation("androidx.security:security-crypto:1.1.0-alpha06")';
const CORE_DEP = 'implementation("androidx.core:core-ktx:1.13.1")';

function withSmsReceiverManifest(config) {
  return withAndroidManifest(config, (cfg) => {
    const mainApp = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    const receivers = Array.isArray(mainApp.receiver) ? mainApp.receiver : [];

    const filtered = receivers.filter(
      (r) => r?.$?.['android:name'] !== SMS_RECEIVER_NAME
    );

    filtered.push({
      $: {
        'android:name': SMS_RECEIVER_NAME,
        'android:enabled': 'true',
        'android:exported': 'true',
        'android:permission': 'android.permission.BROADCAST_SMS',
      },
      'intent-filter': [
        {
          $: { 'android:priority': '999' },
          action: [{ $: { 'android:name': 'android.provider.Telephony.SMS_RECEIVED' } }],
        },
      ],
    });

    mainApp.receiver = filtered;
    return cfg;
  });
}

function withSmsGradleDependencies(config) {
  return withAppBuildGradle(config, (cfg) => {
    let contents = cfg.modResults.contents;
    const depsToAdd = [WORK_DEP, CRYPTO_DEP, CORE_DEP].filter(
      (dep) => !contents.includes(dep.split(':')[1])
    );

    if (depsToAdd.length > 0 && contents.includes('dependencies {')) {
      const injection = `dependencies {\n    ${depsToAdd.join('\n    ')}`;
      contents = contents.replace('dependencies {', injection);
      cfg.modResults.contents = contents;
    }

    return cfg;
  });
}

function withSmsMainApplication(config) {
  return withMainApplication(config, (cfg) => {
    const pkg = cfg.android?.package || 'com.financetracker.app';
    let contents = cfg.modResults.contents;
    const isKotlin = cfg.modResults.language === 'kt';

    if (isKotlin) {
      const importLine = `import ${pkg}.sms.SmsCapturePackage`;
      if (!contents.includes(importLine)) {
        contents = contents.replace(
          /package\s+[^\r\n]+/,
          (match) => `${match}\n${importLine}`
        );
      }

      if (!contents.includes('SmsCapturePackage()')) {
        if (contents.includes('PackageList(this).packages.apply {')) {
          contents = contents.replace(
            'PackageList(this).packages.apply {',
            'PackageList(this).packages.apply {\n              add(SmsCapturePackage())'
          );
        } else if (/val\s+packages\s*=\s*PackageList\(this\)\.packages[\s\S]*?return\s+packages/.test(contents)) {
          contents = contents.replace(
            /return\s+packages/,
            'packages.add(SmsCapturePackage())\n            return packages'
          );
        } else if (contents.includes('override fun getPackages(): List<ReactPackage>')) {
          contents = contents.replace(
            /return\s+PackageList\(this\)\.packages/,
            'return PackageList(this).packages.apply { add(SmsCapturePackage()) }'
          );
        }
      }
    } else {
      const javaImport = `import ${pkg}.sms.SmsCapturePackage;`;
      if (!contents.includes(javaImport)) {
        contents = contents.replace(
          /package\s+[^;\r\n]+;/,
          (match) => `${match}\n${javaImport}`
        );
      }
      if (!contents.includes('new SmsCapturePackage()') && contents.includes('return packages;')) {
        contents = contents.replace(
          'return packages;',
          'packages.add(new SmsCapturePackage());\n      return packages;'
        );
      }
    }

    cfg.modResults.contents = contents;
    return cfg;
  });
}

function withSmsKotlinSources(config) {
  return withDangerousMod(config, [
    'android',
    async (cfg) => {
      const pkg = cfg.android?.package || 'com.financetracker.app';
      const srcDir = path.join(cfg.modRequest.projectRoot, 'plugins', 'android', 'sms');
      const destDir = path.join(
        cfg.modRequest.platformProjectRoot,
        'app',
        'src',
        'main',
        'java',
        ...pkg.split('.'),
        'sms'
      );

      fs.mkdirSync(destDir, { recursive: true });
      const files = fs.readdirSync(srcDir).filter((f) => f.endsWith('.kt'));
      for (const file of files) {
        const raw = fs.readFileSync(path.join(srcDir, file), 'utf8');
        const rendered = raw.replace(/__PACKAGE_NAME__/g, pkg);
        fs.writeFileSync(path.join(destDir, file), rendered, 'utf8');
      }

      return cfg;
    },
  ]);
}

function withAndroidSmsAutoCapture(config) {
  let next = withSmsReceiverManifest(config);
  next = withSmsGradleDependencies(next);
  next = withSmsMainApplication(next);
  next = withSmsKotlinSources(next);
  return next;
}

module.exports = withAndroidSmsAutoCapture;

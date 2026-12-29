import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

function readText(relPath) {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

function writeTextIfChanged(relPath, nextContent) {
  const fullPath = path.join(ROOT, relPath);
  const current = fs.readFileSync(fullPath, 'utf8');
  if (current === nextContent) {
    return false;
  }
  fs.writeFileSync(fullPath, nextContent, 'utf8');
  return true;
}

function extractArg(prefix) {
  const found = process.argv.find((arg) => arg.startsWith(prefix));
  return found ? found.slice(prefix.length).trim() : '';
}

function extractMajor(semverRange, fallback) {
  const m = String(semverRange ?? '').match(/(\d+)/);
  return m ? m[1] : fallback;
}

function computeVersionCode(version) {
  const parts = version.split('.').map((p) => Number.parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return 10000;
  }
  return parts[0] * 10000 + parts[1] * 100 + parts[2];
}

function formatItalianNumber(n) {
  return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function replaceBlock(content, markerName, newInner) {
  const startMarker = `<!-- AUTO:${markerName}:START -->`;
  const endMarker = `<!-- AUTO:${markerName}:END -->`;
  const startIdx = content.indexOf(startMarker);
  const endIdx = content.indexOf(endMarker);
  if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
    throw new Error(`Missing marker pair for ${markerName} in README.md`);
  }
  const before = content.slice(0, startIdx + startMarker.length);
  const after = content.slice(endIdx);
  return `${before}\n${newInner}\n${after}`;
}

function main() {
  const pkg = JSON.parse(readText('package.json'));
  const versionTs = readText('src/app/core/version.ts');
  const variablesGradle = readText('android/variables.gradle');
  const catalogJson = JSON.parse(readText('public/data/exercise-catalog.json'));

  const tsVersionMatch = versionTs.match(/APP_VERSION\s*=\s*'([^']+)'/);
  const version =
    extractArg('--version=') ||
    process.env.RELEASE_VERSION?.trim() ||
    tsVersionMatch?.[1] ||
    pkg.version;

  const tsCodeMatch = versionTs.match(/APP_VERSION_CODE\s*=\s*(\d+)/);
  const envCode = Number.parseInt(process.env.RELEASE_CODE ?? '', 10);
  const versionCode = Number.isFinite(envCode)
    ? envCode
    : tsCodeMatch
      ? Number.parseInt(tsCodeMatch[1], 10)
      : computeVersionCode(version);

  const rawDate = extractArg('--date=') || process.env.RELEASE_DATE?.trim();
  const todayIso = new Date().toISOString().slice(0, 10);
  const publishedAt = rawDate
    ? rawDate
    : `${todayIso}T00:00:00.000Z`;
  const publishedDateShort = publishedAt.slice(0, 10);

  const angularMajor = extractMajor(pkg.dependencies?.['@angular/core'], '22');
  const capacitorMajor = extractMajor(pkg.dependencies?.['@capacitor/core'], '9');

  const minSdk = variablesGradle.match(/minSdkVersion\s*=\s*(\d+)/)?.[1] ?? '26';
  const targetSdk = variablesGradle.match(/targetSdkVersion\s*=\s*(\d+)/)?.[1] ?? '37';
  const compileSdk = variablesGradle.match(/compileSdkVersion\s*=\s*(\d+)/)?.[1] ?? '37';

  const codexCount = formatItalianNumber(catalogJson.count ?? 1324);

  const tag = `v${version}`;
  const releaseUrl = `https://github.com/lukaferro/FitTracker/releases/tag/${tag}`;

  let readme = readText('README.md');

  readme = replaceBlock(
    readme,
    'STACK-BADGES',
    [
      `[![Release](https://img.shields.io/github/v/release/lukaferro/FitTracker?style=for-the-badge&color=06B6D4&label=Release)](https://github.com/lukaferro/FitTracker/releases)`,
      `[![Android Build](https://img.shields.io/github/actions/workflow/status/lukaferro/FitTracker/release-android.yml?style=for-the-badge&label=Android%20Build)](https://github.com/lukaferro/FitTracker/actions/workflows/release-android.yml)`,
      `![Angular](https://img.shields.io/badge/Angular-${angularMajor}-DD0031?style=for-the-badge&logo=angular&logoColor=white)`,
      `![Capacitor](https://img.shields.io/badge/Capacitor-${capacitorMajor}-119EFF?style=for-the-badge&logo=capacitor&logoColor=white)`,
      `![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20AI-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white)`,
      `![License](https://img.shields.io/badge/License-MIT-F59E0B?style=for-the-badge)`,
    ].join('\n')
  );

  readme = replaceBlock(
    readme,
    'LATEST-RELEASE',
    `<p><b>Ultima release:</b> <a href="${releaseUrl}"><code>${tag}</code></a> · <code>versionCode ${versionCode}</code> · ${publishedDateShort} · <a href="${releaseUrl}">Scarica APK</a></p>`
  );

  readme = replaceBlock(
    readme,
    'ANDROID-REQS',
    [
      '| Requisito Android | Versione |',
      '| :--- | :--- |',
      `| \`minSdkVersion\` | ${minSdk} |`,
      `| \`targetSdkVersion\` | ${targetSdk} |`,
      `| \`compileSdkVersion\` | ${compileSdk} |`,
      '| Architetture | `arm64-v8a`, `armeabi-v7a` |',
    ].join('\n')
  );

  readme = replaceBlock(
    readme,
    'RELEASE-EXAMPLES',
    [
      '```bash',
      '# Build APK Debug',
      'npm run android:apk',
      '# → android/app/build/outputs/apk/debug/app-debug.apk',
      '',
      '# Build APK Release firmato (dopo aver configurato android/gradle.properties)',
      'npm run android:sync',
      'cd android && ./gradlew assembleRelease',
      '# → android/app/build/outputs/apk/release/app-release.apk',
      '',
      '# Pubblica manualmente su Supabase Storage',
      'export SUPABASE_SERVICE_ROLE_KEY="eyJ..."',
      `npm run android:publish-release "Release ${tag}"`,
      '```',
      '',
      '```json',
      '{',
      `  "version": "${version}",`,
      `  "versionCode": ${versionCode},`,
      '  "apkUrl": "https://<PROJECT>.supabase.co/storage/v1/object/public/app-releases/app-release.apk",',
      `  "changelog": "Release ${tag}",`,
      `  "publishedAt": "${publishedAt}"`,
      '}',
      '```',
    ].join('\n')
  );

  readme = replaceBlock(
    readme,
    'RELEASE-TAG-CMD',
    [
      '```bash',
      `git tag -a ${tag} -m "Release ${tag}"`,
      `git push origin ${tag}`,
      '```',
    ].join('\n')
  );

  readme = readme.replace(
    /<!-- AUTO:CODEX-COUNT -->[\s\S]*?<!-- \/AUTO:CODEX-COUNT -->/g,
    `<!-- AUTO:CODEX-COUNT -->${codexCount}<!-- /AUTO:CODEX-COUNT -->`
  );

  const readmeChanged = writeTextIfChanged('README.md', readme);

  let archSvg = readText('docs/architecture.svg');
  archSvg = archSvg
    .replace(
      /Angular \d+ · Capacitor \d+ · Tailwind/,
      `Angular ${angularMajor} · Capacitor ${capacitorMajor} · Tailwind`
    )
    .replace(
      /[\d.]+ esercizi IT\/EN/,
      `${codexCount} esercizi IT/EN`
    );
  const archChanged = writeTextIfChanged('docs/architecture.svg', archSvg);

  console.log(
    `README sync (${tag}, code=${versionCode}, date=${publishedDateShort}, codex=${codexCount}, Angular ${angularMajor}, Capacitor ${capacitorMajor}, SDK ${minSdk}-${targetSdk}) -> README:${readmeChanged ? 'updated' : 'unchanged'}, arch.svg:${archChanged ? 'updated' : 'unchanged'}`
  );
}

main();

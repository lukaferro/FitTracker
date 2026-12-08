import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const versionPath = path.join(rootDir, 'src', 'app', 'core', 'version.ts');
const envPath = path.join(rootDir, 'src', 'environments', 'environment.ts');
const apkPath = path.join(
  rootDir,
  'android',
  'app',
  'build',
  'outputs',
  'apk',
  'debug',
  'app-debug.apk'
);

const versionSource = fs.readFileSync(versionPath, 'utf8');
const envSource = fs.readFileSync(envPath, 'utf8');

const versionMatch = /APP_VERSION\s*=\s*'([^']+)'/.exec(versionSource);
const codeMatch = /APP_VERSION_CODE\s*=\s*(\d+)/.exec(versionSource);
const urlMatch = /supabaseUrl:\s*'([^']+)'/.exec(envSource);

if (!versionMatch || !codeMatch || !urlMatch) {
  console.error('Impossibile leggere APP_VERSION, APP_VERSION_CODE o supabaseUrl.');
  process.exit(1);
}

const version = versionMatch[1];
const versionCode = Number.parseInt(codeMatch[1], 10);
const supabaseUrl = urlMatch[1].replace(/\/$/, '');
const serviceRoleKey = process.env['SUPABASE_SERVICE_ROLE_KEY']?.trim();

if (!serviceRoleKey) {
  console.error(
    'Errore: imposta la variabile d\'ambiente SUPABASE_SERVICE_ROLE_KEY prima di pubblicare la release.'
  );
  process.exit(1);
}

if (!fs.existsSync(apkPath)) {
  console.error(`APK non trovato in ${apkPath}. Esegui prima "npm run android:apk".`);
  process.exit(1);
}

const changelogArg = process.argv.slice(2).join(' ').trim();
const changelog =
  process.env['RELEASE_CHANGELOG']?.trim() ||
  changelogArg ||
  `Aggiornamento FitTracker v${version} (build ${versionCode})`;

async function uploadToBucket(objectName, body, contentType) {
  const endpoint = `${supabaseUrl}/storage/v1/object/app-releases/${objectName}`;
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${serviceRoleKey}`,
      apikey: serviceRoleKey,
      'Content-Type': contentType,
      'x-upsert': 'true',
    },
    body,
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Upload ${objectName} fallito (${response.status}): ${text}`);
  }
}

async function main() {
  const apkBuffer = fs.readFileSync(apkPath);
  console.log(`Caricamento app-debug.apk (${(apkBuffer.length / (1024 * 1024)).toFixed(2)} MB)...`);
  await uploadToBucket(
    'app-debug.apk',
    apkBuffer,
    'application/vnd.android.package-archive'
  );

  const manifest = {
    version,
    versionCode,
    apkUrl: `${supabaseUrl}/storage/v1/object/public/app-releases/app-debug.apk`,
    changelog,
    publishedAt: new Date().toISOString(),
  };

  console.log(`Caricamento version.json (v${version}, build ${versionCode})...`);
  await uploadToBucket(
    'version.json',
    JSON.stringify(manifest, null, 2),
    'application/json'
  );

  console.log('Release Android pubblicata su Supabase Storage (app-releases).');
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});

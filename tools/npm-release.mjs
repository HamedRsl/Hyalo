import { execFileSync } from 'node:child_process';
import { appendFileSync, readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const packagePath = 'projects/hyalo/package.json';
const readJson = (path) => JSON.parse(readFileSync(path, 'utf8'));

export function previousVersion(before) {
  if (!/^[\da-f]{40}$/i.test(before)) throw new Error('Expected the previous main commit SHA');
  // Branch creation has no earlier version to compare.
  if (/^0+$/.test(before)) return null;
  return JSON.parse(execFileSync('git', ['show', `${before}:${packagePath}`], { encoding: 'utf8' }))
    .version;
}

export async function inspectRelease(previous, manifest, request = fetch) {
  const { name, version } = manifest;
  if (name !== '@hyalo/angular' || typeof version !== 'string' || !version) {
    throw new Error('Expected a valid @hyalo/angular manifest with a version');
  }
  if (previous === null) return { publish: false, reason: 'main has no prior commit' };
  if (typeof previous !== 'string' || !previous) throw new Error('Missing previous package version');
  if (version === previous) return { publish: false, reason: 'package version unchanged' };

  const url = `https://registry.npmjs.org/${encodeURIComponent(name)}/${encodeURIComponent(version)}`;
  const response = await request(url, { signal: AbortSignal.timeout(15_000) });
  if (response.status === 404) {
    return { publish: true, tag: version.split('+')[0].includes('-') ? 'next' : 'latest' };
  }
  if (response.status !== 200) {
    throw new Error(`npm registry returned HTTP ${response.status} for ${name}@${version}`);
  }
  const published = await response.json();
  if (published.name !== name || published.version !== version) {
    throw new Error(`npm registry returned unexpected metadata for ${name}@${version}`);
  }
  return { publish: false, reason: `${name}@${version} already published` };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const manifest = readJson(packagePath);
  const result = await inspectRelease(previousVersion(process.argv[2] ?? ''), manifest);
  if (!result.publish) {
    console.log(`Skipping release: ${result.reason}`);
    appendFileSync(process.env.GITHUB_OUTPUT, 'publish=false\n');
  } else {
    const { packageManager } = readJson('package.json');
    if (!/^npm@\d+\.\d+\.\d+$/.test(packageManager)) throw new Error('Expected pinned npm CLI');
    console.log(`Publishing ${manifest.name}@${manifest.version} to ${result.tag}`);
    appendFileSync(
      process.env.GITHUB_OUTPUT,
      `publish=true\nnpm=${packageManager}\ntag=${result.tag}\n`,
    );
  }
}

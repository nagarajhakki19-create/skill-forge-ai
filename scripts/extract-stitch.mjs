import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const stitchDir = path.join(rootDir, 'stitch_skill_connect');
const outDir = path.join(rootDir, 'src', 'stitch-screens');

// Read routes.ts to extract legacyPaths -> path mappings without needing TS compilation
const routesTs = fs.readFileSync(path.join(rootDir, 'src', 'routes', 'routes.ts'), 'utf8');
const routeBlocks = routesTs.match(/\{[\s\S]*?id:\s*'[^']+'[\s\S]*?\}/g) || [];

const routeList = [];
const legacyMap = new Map();

for (const block of routeBlocks) {
  const idMatch = block.match(/id:\s*'([^']+)'/);
  const pathMatch = block.match(/path:\s*'([^']+)'/);
  const legacyMatch = block.match(/legacyPaths:\s*\[([\s\S]*?)\]/);
  if (!idMatch || !pathMatch) continue;
  const id = idMatch[1];
  const spaPath = pathMatch[1];
  routeList.push({ id, path: spaPath });

  if (legacyMatch) {
    const items = legacyMatch[1].match(/'([^']+)'/g) || [];
    for (const raw of items) {
      const clean = raw.slice(1, -1);
      legacyMap.set(clean, spaPath);
    }
  }
}

function rewriteLegacyUrls(text) {
  let result = text;
  // Sort by length descending so '../admin-control/AdminOverview.html' matches before 'AdminOverview.html'
  const entries = Array.from(legacyMap.entries()).sort((a, b) => b[0].length - a[0].length);
  for (const [legacy, spaPath] of entries) {
    // Replace href="legacy" or href="legacy#..."
    const escaped = legacy.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    result = result.replace(new RegExp(`href="${escaped}(#[^"]*)?"`, 'g'), (_, hash) => {
      return `href="${spaPath}${hash || ''}"`;
    });
    // Replace JS location.href = 'legacy' or "legacy"
    result = result.replace(new RegExp(`(['"])${escaped}\\1`, 'g'), `'${spaPath}'`);
  }
  return result;
}

fs.mkdirSync(outDir, { recursive: true });

const exportedIds = [];

for (const { id } of routeList) {
  const htmlPath = path.join(stitchDir, id, 'code.html');
  if (!fs.existsSync(htmlPath)) {
    console.warn(`Missing HTML for ${id}: ${htmlPath}`);
    continue;
  }

  const raw = fs.readFileSync(htmlPath, 'utf8');

  // Extract <title>
  const titleMatch = raw.match(/<title>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? titleMatch[1].trim() : 'SkillForge AI';

  // Extract <style> blocks
  const styleBlocks = [];
  for (const m of raw.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) {
    const css = m[1].trim();
    // Skip the single-line material-symbols-outlined rule already in index.css
    if (css && !css.startsWith('.material-symbols-outlined { display: inline-block; width: 1em;')) {
      styleBlocks.push(css);
    }
  }

  // Extract <body> content
  const bodyMatch = raw.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  let bodyContent = bodyMatch ? bodyMatch[1] : raw;

  // Extract inline <script> blocks from body (excluding tailwind CDN and tailwind-config)
  const scripts = [];
  bodyContent = bodyContent.replace(/<script([^>]*)>([\s\S]*?)<\/script>/gi, (full, attrs, code) => {
    if (/src=/i.test(attrs) || /id="tailwind-config"/i.test(attrs)) {
      return '';
    }
    const cleaned = rewriteLegacyUrls(code.trim());
    if (cleaned) scripts.push(cleaned);
    return '';
  });

  bodyContent = rewriteLegacyUrls(bodyContent.trim());

  const screenObj = {
    id,
    title,
    styles: styleBlocks.join('\n'),
    bodyHtml: bodyContent,
    scripts,
  };

  const tsContent = `import type { StitchScreenData } from '../components/layout/StitchScreenRenderer';\n\nexport const screen: StitchScreenData = ${JSON.stringify(screenObj, null, 2)};\n`;
  fs.writeFileSync(path.join(outDir, `${id}.ts`), tsContent, 'utf8');
  exportedIds.push(id);
}

// Write index.ts with lazy loaders
const indexLines = [
  "import type { StitchScreenData } from '../components/layout/StitchScreenRenderer';",
  '',
  'export const STITCH_SCREEN_LOADERS: Record<string, () => Promise<{ screen: StitchScreenData }>> = {',
  ...exportedIds.map((id) => `  '${id}': () => import('./${id}'),`),
  '};',
  '',
];
fs.writeFileSync(path.join(outDir, 'index.ts'), indexLines.join('\n'), 'utf8');

console.log(`Extracted ${exportedIds.length} Stitch screens to src/stitch-screens/`);

// Scaffold a new game from src/games/_template (PLAN.md §3).
// Usage: npm run new-game -- --id my-game
import { cpSync, existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const KEBAB_CASE = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function fail(message) {
  console.error(`new-game: ${message}`);
  process.exit(1);
}

const args = process.argv.slice(2);
const idIndex = args.indexOf('--id');
const id = idIndex !== -1 ? args[idIndex + 1] : undefined;
if (!id) fail('usage: npm run new-game -- --id my-game');
if (!KEBAB_CASE.test(id)) fail(`id must be kebab-case (a-z, 0-9, dashes), got "${id}"`);

const root = fileURLToPath(new URL('..', import.meta.url));
const templateDir = join(root, 'src', 'games', '_template');
const targetDir = join(root, 'src', 'games', id);

if (!existsSync(templateDir)) fail('src/games/_template is missing');
if (existsSync(targetDir)) fail(`src/games/${id} already exists`);

cpSync(templateDir, targetDir, { recursive: true });

const titleCase = id
  .split('-')
  .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
  .join(' ');

for (const file of readdirSync(targetDir)) {
  const filePath = join(targetDir, file);
  if (!statSync(filePath).isFile()) continue;
  const source = readFileSync(filePath, 'utf8');
  writeFileSync(
    filePath,
    source.replaceAll('_template', id).replaceAll("title: 'Template'", `title: '${titleCase}'`),
  );
}

console.log(`Created src/games/${id}/ ("${titleCase}").`);
console.log('It appears in the catalogue automatically — no shell changes needed.');
console.log('Next: edit manifest.ts (description, tags, controls, aspectRatio),');
console.log('then build your game in logic.ts / renderer.ts / index.ts.');

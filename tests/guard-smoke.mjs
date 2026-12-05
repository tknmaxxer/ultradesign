/** Run: node tests/guard-smoke.mjs --app /path/to/app-with-guard-dependencies */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const { values } = parseArgs({ options: { app: { type: 'string' } } });
if (!values.app) throw new Error('Use --app /path/to/app-with-guard-dependencies');
const check = fileURLToPath(new URL('../skills/zerodesign/assets/templates/guard/check.mjs', import.meta.url));
const root = await mkdtemp(path.join(tmpdir(), 'zd-guard-'));
let cases = 0;
try {
  for (const dir of ['src/system', 'src/motion', 'src/scenes', 'generated']) {
    await mkdir(path.join(root, dir), { recursive: true });
  }
  await symlink(path.resolve(values.app, 'node_modules'), path.join(root, 'node_modules'));
  await writeFile(path.join(root, 'package.json'), '{"type":"module"}');
  await writeFile(path.join(root, 'generated/tokens.css'), ':root { --color-action: #174ea6; }');
  await writeFile(path.join(root, 'generated/tokens.ts'), 'export const tokens = { colors: { action: "#174ea6" } } as const;');
  const config = {
    sources: 'src', tokens: 'generated/tokens.css',
    systemEntries: ['src/system'], motionEntries: ['src/motion'], sceneEntries: ['src/scenes'],
    fontFaces: [],
  };
  const configure = async () => writeFile(path.join(root, 'zd-guard.config.json'), JSON.stringify(config));
  await configure();
  const motion = `import { animate } from 'motion';
import { gsap } from 'gsap';
import { tokens } from '../../generated/tokens';
export function animateElement(element) {
  element.style.color = tokens.colors.action;
  element.style.transform = 'translateX(0)';
  requestAnimationFrame(() => gsap.to(element, { opacity: 1 }));
  return animate(element, { opacity: 1 });
}`;
  const scene = `import * as THREE from 'three';
import { Canvas } from '@react-three/fiber';
import { tokens } from '../../generated/tokens';
export const material = new THREE.MeshBasicMaterial({ color: tokens.colors.action });
export function Scene() { return <Canvas><mesh><meshBasicMaterial color={tokens.colors.action} /></mesh></Canvas>; }`;
  const system = `import { Scene } from '../scenes/Scene';
export function Hero() { return <Scene />; }`;
  const product = `import { Hero } from './system/Hero';
export function App() { return <main><Hero /></main>; }`;
  const put = (name, content) => writeFile(path.join(root, name), content);
  await put('src/motion/entrance.ts', motion);
  await put('src/scenes/Scene.tsx', scene);
  await put('src/system/Hero.tsx', system);
  await put('src/App.tsx', product);
  const run = (expected, label) => {
    const result = spawnSync(process.execPath, [check, root], { encoding: 'utf8', timeout: 30000 });
    assert.equal(result.status, expected, `${label}\n${result.stdout}\n${result.stderr}`);
    cases += 1;
  };
  run(0, 'sanctioned motion and scene implementations compose through system');
  for (const literal of ['"#ff00aa"', '"rgb(1, 2, 3)"', '`#ff00aa`', '0xff00aa']) {
    await put('src/motion/entrance.ts', motion + `\nexport const badColor = ${literal};`);
    run(1, 'literal motion color rejected');
    await put('src/motion/entrance.ts', motion);
    await put('src/scenes/Scene.tsx', scene + `\nexport const badColor = ${literal};`);
    run(1, 'literal scene color rejected');
    await put('src/scenes/Scene.tsx', scene);
  }
  await put('src/App.tsx', `import { Scene } from './scenes/Scene'; export function App() { return <Scene />; }`);
  run(1, 'product cannot import scene implementation directly');
  await put('src/App.tsx', product);
  for (const forbidden of [
    "import { animate } from 'motion';",
    "export { Canvas } from '@react-three/fiber';",
    "const scene = import('three');",
    "const gsap = require('gsap');",
    'requestAnimationFrame(() => {});',
    'window.requestAnimationFrame(() => {});',
    "document.body.style.opacity = '1';",
  ]) {
    await put('src/system/Hero.tsx', system + '\n' + forbidden);
    run(1, 'ordinary system entry has no visual permissions');
  }
  await put('src/system/Hero.tsx', system);
  config.motionEntries = 'src/motion';
  await configure();
  run(2, 'invalid optional entry shape rejected');
  config.motionEntries = ['src/motion'];
  config.sceneEntries = ['generated'];
  await configure();
  run(2, 'visual entries must remain inside sources');
  delete config.motionEntries;
  delete config.sceneEntries;
  await configure();
  await put('src/motion/entrance.ts', 'export const available = true;');
  await put('src/scenes/Scene.tsx', 'export const Scene = () => <div />;');
  run(0, 'optional entries preserve old config');

  // Values DESIGN.md owns: palette reach-through and free spacing, radius, motion, shadow and opacity literals.
  await put('generated/tokens.css', `:root { --color-palette-blue: #174ea6; --color-action: var(--color-palette-blue);
  --space-md: 1rem; --radius-control: 0.5rem; --motion-duration-quick: 110ms; --component-card-shadow: 0 1px 2px var(--color-action); }`);
  const css = `.hero { color: var(--color-action); padding: var(--space-md); gap: 0; margin: calc(var(--space-md) * 2) auto;
  border-radius: var(--radius-control); transition: opacity var(--motion-duration-quick); opacity: 1;
  box-shadow: var(--component-card-shadow); max-width: 36rem; }
@media (prefers-reduced-motion: reduce) { * { transition-duration: 0.001ms !important; animation-delay: 0s !important; } }`;
  await put('src/system/Hero.module.css', css);
  run(0, 'tokenized component CSS passes');
  for (const declaration of [
    'color: var(--color-palette-blue);', 'padding: 12px;', 'gap: 0.75rem;', 'margin: var(--space-md, 12px);',
    'border-radius: 30px;', 'transition: opacity 200ms;', 'animation-duration: .3s;',
    'box-shadow: 0 2px 6px var(--color-action);', 'opacity: 0.38;', 'stroke-width: 0.35;',
  ]) {
    await put('src/system/Hero.module.css', css.replace('max-width: 36rem;', `max-width: 36rem; ${declaration}`));
    run(1, `owned literal rejected: ${declaration}`);
  }
  await put('src/system/Hero.module.css', css);
  await put('src/system/Hero.tsx', system + '\nexport const Mark = () => <svg><path fill="var(--color-palette-blue)" /></svg>;');
  run(1, 'palette paint rejected in JSX');
  await put('src/system/Hero.tsx', system + '\nexport const Mark = () => <svg><path fill="var(--color-action)" /></svg>;');
  run(0, 'role paint accepted in JSX');
  await put('src/motion/entrance.ts', "export const glow = 'var(--color-palette-blue)';");
  run(1, 'palette string rejected in JS');
  await put('src/motion/entrance.ts', 'export const available = true;');

  // Stories are the owner's review surface and follow the product's value rules.
  await mkdir(path.join(root, 'stories'));
  config.storySources = 'stories';
  await configure();
  const story = `import { Hero } from '../src/system/Hero';
export default { title: 'Hero' };
export const Default = () => <div className="frame"><Hero /></div>;`;
  await put('stories/Hero.stories.tsx', story);
  await put('stories/Docs.mdx', '# Docs\n\n<div style={{ padding: 13 }} />');
  await put('stories/specimens.css', '.frame { max-width: 22rem; padding: var(--space-md); }');
  run(0, 'stories composing system components pass; MDX docs are left to Storybook tests');
  await put('stories/specimens.css', '.frame { padding: 12px; }');
  run(1, 'story CSS literal rejected');
  await put('stories/specimens.css', '.frame { padding: var(--space-md); }');
  await put('stories/Hero.stories.tsx', story.replace('className="frame"', 'style={{ padding: 8 }}'));
  run(1, 'story inline style rejected');
  await put('stories/Hero.stories.tsx', story.replace('<Hero />', '<button>Go</button>'));
  run(1, 'story native control rejected');
  await put('stories/Hero.stories.tsx', story);
  config.storySources = 'src/system';
  await configure();
  run(2, 'storySources must sit outside sources');
  console.log(`Guard fixture: ${cases} cases passed.`);
} finally {
  await rm(root, { recursive: true, force: true });
}

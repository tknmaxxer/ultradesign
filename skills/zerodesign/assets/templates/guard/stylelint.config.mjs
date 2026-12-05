const ruleName = 'zerodesign/token-styles';
const globalKeywords = new Set(['inherit', 'initial', 'unset', 'revert', 'revert-layer']);
const pixelSize = /^[+-]?(?:\d*\.?\d+)(?:e[+-]?\d+)?px$/i;
const palette = /var\(\s*--color-palette-/i;
const length = /^[+-]?(?:\d*\.?\d+)(?:e[+-]?\d+)?(?:px|rem|em|ch)$/i;
const time = /^[+-]?(?:\d*\.?\d+)m?s$/i;
const number = /^[+-]?(?:\d*\.?\d+)(?:e[+-]?\d+)?$/;
const zero = /^[+-]?0*\.?0+(?:[a-z%]*)$/i;
// A value the contract owns: written as a literal here, it drifts from DESIGN.md without any check failing.
const scaled = [
  [/^(?:margin|padding)(?:-[a-z-]+)?$|^(?:gap|row-gap|column-gap)$/i, length,
    'Use the spacing scale (var(--space-*)) or a component token; add a missing step to DESIGN.md.'],
  [/radius$/i, length, 'Use a radius token (var(--radius-*)) or a component token; add a missing shape to DESIGN.md.'],
  [/^(?:transition|animation)(?:-duration|-delay)?$/i, time, 'Use motion duration tokens (var(--motion-duration-*)).'],
  [/^box-shadow$/i, length, 'Shadows belong in components.* tokens (Elevation & Depth in DESIGN.md).'],
  [/^(?:opacity|fill-opacity|stroke-opacity|stop-opacity|stroke-width)$/i, number,
    'Promote this value to a components.* token in DESIGN.md.'],
];

export function createStylelintConfig({
  stylelint, parseValue, fontFamilies, fontSizes, namespaces, fontFaces,
}) {
  const generatedName = (name) => name.startsWith('--') && namespaces.has(name.slice(2).split('-')[0]);
  const rule = (enabled) => (root, result) => {
    if (!stylelint.utils.validateOptions(result, ruleName, { actual: enabled, possible: [true] })) return;
    const reject = (node, message) => stylelint.utils.report({ ruleName, result, node, message });

    root.walkDecls((decl) => {
      if (generatedName(decl.prop)) {
        reject(decl, 'Do not redeclare generated token namespaces outside the configured tokens stylesheet.');
      }
      if (palette.test(decl.value)) {
        reject(decl, 'Use a colour role (var(--color-<role>)), not the palette; add a role to DESIGN.md.');
      }
      const owned = scaled.find(([property]) => property.test(decl.prop));
      if (!owned) return;
      const [, literal, message] = owned;
      let found = false;
      parseValue(decl.value).walk((node) => {
        // Literals inside var() fallbacks are still literals; inside other functions too (calc, min, max).
        if (node.type !== 'word' || !literal.test(node.value) || zero.test(node.value)) return;
        if (literal === number && node.value.replace(/^\+/, '') === '1') return;
        // Sub-millisecond durations are the reduced-motion "off" reset that still fires animation events.
        if (literal === time && parseFloat(node.value) * (/ms$/i.test(node.value) ? 1 : 1000) < 1) return;
        found = true;
      });
      if (found) reject(decl, message);
    });
    root.walkAtRules(/^property$/i, (node) => {
      if (generatedName(node.params.trim())) {
        reject(node, 'Do not register generated token namespaces outside the configured tokens stylesheet.');
      }
    });

    root.walkDecls(/^(?:font|font-size|font-family)$/i, (decl) => {
      const property = decl.prop.toLowerCase();
      const lowerValue = decl.value.trim().toLowerCase();
      if (globalKeywords.has(lowerValue)) return;
      const value = parseValue(decl.value);

      if (property === 'font') {
        reject(decl, 'Use font longhands with generated typography tokens instead of the font shorthand.');
        return;
      }
      if (property === 'font-family') {
        const inFontFace = decl.parent.type === 'atrule' && decl.parent.name.toLowerCase() === 'font-face';
        if (inFontFace && fontFaces.has(lowerValue.replace(/^(['"])(.*)\1$/, '$2'))) return;
        const [token, ...rest] = value.nodes.filter((node) => node.type !== 'space' && node.type !== 'comment');
        if (token?.type === 'function' && token.value.toLowerCase() === 'var' && !rest.length
            && fontFamilies.has(parseValue.stringify(token.nodes).trim())) return;
        reject(decl, 'Use exactly one generated font-family token, without a custom fallback.');
        return;
      }
      value.walk((node) => {
        if (node.type === 'word' && pixelSize.test(node.value)) {
          reject(decl, 'Replace raw px font sizes with generated typography tokens.');
        }
        if (node.type === 'function' && node.value.toLowerCase() === 'var') {
          const variable = node.nodes.find((child) => child.type !== 'space' && child.type !== 'comment');
          if (!fontSizes.has(variable?.value)) reject(decl, 'Font size variables must come from the generated type scale.');
        }
      });
    });
  };

  return {
    plugins: [stylelint.createPlugin(ruleName, rule)],
    rules: {
      'color-no-hex': true,
      'function-disallowed-list': [/^rgba?$/i, /^hsla?$/i],
      [ruleName]: true,
    },
  };
}

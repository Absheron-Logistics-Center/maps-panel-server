// autoLabels.js: a build step (Babel plugin, used by vite.config.js) that makes
// EVERY fixed word of the interface renameable by the Mətn redaktoru, without
// wrapping each one in t() by hand.
//
// It rewrites, in our own .jsx files only:
//   <b>Yeni qrup</b>                      ->  <b><__L s="Yeni qrup" /></b>
//   {busy ? 'Saxlanılır…' : 'Saxla'}      ->  {busy ? <__L s="Saxlanılır…" /> : <__L s="Saxla" />}
//   {ok && 'Hazırdır'}                    ->  {ok && <__L s="Hazırdır" />}
// __L (labels/AutoLabel.jsx) shows the text, the renamed text if someone renamed
// it, and a pencil in text-edit mode. Same text = same name everywhere (textId).
//
//   placeholder="Axtar..."               ->  placeholder={__R("Axtar...")} data-lph="Axtar..."
// Left alone: other attributes (title, aria-label, ...), text inside <option>,
// <textarea>, <title>, <style>, <script> and SVG, and text without letters.
const SKIP_PARENTS = new Set(['option', 'textarea', 'title', 'style', 'script', 'svg', 'text', 'tspan', 'textPath', 'code', 'pre']);
const HAS_LETTER = /\p{L}/u;

// the same whitespace rules React's JSX uses for text children
function cleanJsxText(str) {
  const lines = str.split(/\r\n|\n|\r/);
  let lastNonEmpty = 0;
  for (let i = 0; i < lines.length; i++) if (/[^ \t]/.test(lines[i])) lastNonEmpty = i;
  let out = '';
  for (let i = 0; i < lines.length; i++) {
    const isFirst = i === 0, isLast = i === lines.length - 1, isLastNonEmpty = i === lastNonEmpty;
    let line = lines[i].replace(/\t/g, ' ');
    if (!isFirst) line = line.replace(/^[ ]+/, '');
    if (!isLast) line = line.replace(/[ ]+$/, '');
    if (line) {
      if (!isLastNonEmpty) line += ' ';
      out += line;
    }
  }
  return out;
}

export default function autoLabels({ importFrom }) {
  return function plugin({ types: t }) {
    const elName = (opening) => {
      const n = opening.name;
      if (t.isJSXIdentifier(n)) return n.name;
      if (t.isJSXMemberExpression(n)) return null;
      return null;
    };
    // inside an element whose text must stay a plain string?
    function skipped(path) {
      for (let p = path.parentPath; p; p = p.parentPath) {
        if (p.isJSXElement()) {
          const name = elName(p.node.openingElement);
          if (name && SKIP_PARENTS.has(name)) return true;
          if (p.node.openingElement.attributes.some(a => t.isJSXAttribute(a) && a.name?.name === 'data-no-label')) return true;
        }
        if (p.isJSXAttribute()) return true;
      }
      return false;
    }
    const make = (s, state) => {
      state.autoLabelUsed = true;
      return t.jsxElement(
        t.jsxOpeningElement(t.jsxIdentifier('__L'), [t.jsxAttribute(t.jsxIdentifier('s'), t.jsxExpressionContainer(t.stringLiteral(s)))], true),
        null, [], true
      );
    };
    // a string literal that ends up as a rendered child: {'x'}, {c ? 'x' : 'y'}, {c && 'x'}
    function isRenderedChild(path) {
      let p = path;
      while (p.parentPath && (p.parentPath.isConditionalExpression() || p.parentPath.isLogicalExpression())) {
        if (p.parentPath.isConditionalExpression() && p.key === 'test') return false;
        if (p.parentPath.isLogicalExpression() && p.key === 'left' && p.parentPath.node.operator !== '??') return false;
        p = p.parentPath;
      }
      const c = p.parentPath;
      return !!c && c.isJSXExpressionContainer() && (c.parentPath.isJSXElement() || c.parentPath.isJSXFragment());
    }
    return {
      name: 'auto-labels',
      visitor: {
        Program: {
          enter(path, state) {
            const f = String(state.filename || '').replace(/\\/g, '/');
            // only our own interface code; the label editor itself stays as it is
            state.autoLabelOff = !/\/src\//.test(f) || /\/node_modules\//.test(f) || /\/src\/labels\//.test(f);
          },
          exit(path, state) {
            const spec = [];
            if (state.autoLabelUsed) spec.push(t.importSpecifier(t.identifier('__L'), t.identifier('AutoLabel')));
            if (state.autoPhUsed) spec.push(t.importSpecifier(t.identifier('__R'), t.identifier('autoText')));
            if (spec.length) path.unshiftContainer('body', t.importDeclaration(spec, t.stringLiteral(importFrom)));
          }
        },
        JSXText(path, state) {
          if (state.autoLabelOff) return;
          const s = cleanJsxText(path.node.value);
          if (!s || !HAS_LETTER.test(s) || skipped(path)) return;
          path.replaceWith(t.jsxExpressionContainer(make(s, state)));
        },
        // {`${n} sətir`}  ->  <>{n}<__L s=" sətir" /></>
        TemplateLiteral(path, state) {
          if (state.autoLabelOff || path.parentPath.isTaggedTemplateExpression()) return;
          const { quasis, expressions } = path.node;
          if (!quasis.some(q => HAS_LETTER.test(q.value.cooked || '')) || !isRenderedChild(path) || skipped(path)) return;
          const kids = [];
          quasis.forEach((q, i) => {
            const text = q.value.cooked || '';
            if (text) kids.push(HAS_LETTER.test(text) ? t.jsxExpressionContainer(make(text, state)) : t.jsxExpressionContainer(t.stringLiteral(text)));
            if (i < expressions.length) kids.push(t.jsxExpressionContainer(expressions[i]));
          });
          path.replaceWith(t.jsxFragment(t.jsxOpeningFragment(), t.jsxClosingFragment(), kids));
        },
        // placeholder="Axtar..." on inputs: renamed text shown, pencil next to the box in edit mode
        JSXAttribute(path, state) {
          if (state.autoLabelOff) return;
          const name = path.node.name?.name;
          if (name !== 'placeholder' || path.node.autoLabelDone) return;
          const v = path.node.value;
          let expr;
          if (t.isStringLiteral(v)) {
            if (!HAS_LETTER.test(v.value)) return;
            expr = t.stringLiteral(v.value);
          } else if (t.isJSXExpressionContainer(v) && !t.isJSXEmptyExpression(v.expression)) {
            expr = v.expression;   // placeholder={namePlaceholder}: a text passed in from elsewhere
          } else return;
          // only on plain elements (<input>, <textarea>), not on our own components' props
          const el = path.parentPath.node;
          if (!t.isJSXIdentifier(el.name) || !/^[a-z]/.test(el.name.name)) return;
          state.autoPhUsed = true;
          path.node.autoLabelDone = true;
          path.node.value = t.jsxExpressionContainer(t.callExpression(t.identifier('__R'), [expr]));
          path.insertAfter(t.jsxAttribute(t.jsxIdentifier('data-lph'), t.jsxExpressionContainer(t.cloneNode(expr))));
        },
        StringLiteral(path, state) {
          if (state.autoLabelOff) return;
          const s = path.node.value;
          if (!s || !HAS_LETTER.test(s) || !isRenderedChild(path) || skipped(path)) return;
          path.replaceWith(make(s, state));
        }
      }
    };
  };
}

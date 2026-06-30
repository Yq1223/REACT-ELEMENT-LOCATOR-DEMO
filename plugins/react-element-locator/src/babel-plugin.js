/**
 * babel-plugin-element-locator
 *
 * 编译时为每个 JSX 元素注入 data-unique-key 属性。
 * 格式：<相对文件路径>:<行号>:<元素类型>
 * Fragment 节点（<> / React.Fragment）自动跳过。
 */

const path = require('path');

/* ------------------------------------------------------------------ */
/*  工具函数                                                          */
/* ------------------------------------------------------------------ */

/**
 * 从 JSXOpeningElement 的 name 节点中提取元素/组件名称。
 *   - <div>            → "div"
 *   - <MyButton>       → "MyButton"
 *   - <React.Fragment> → "React.Fragment"
 *   - <>               → "Fragment"
 */
function getElementName(nameNode) {
  if (!nameNode) return 'Unknown';

  // <div> / <MyButton>
  if (nameNode.type === 'JSXIdentifier') {
    return nameNode.name;
  }

  // <React.Fragment> / <Namespace.Component>
  if (nameNode.type === 'JSXMemberExpression') {
    const parts = [];
    let current = nameNode;
    while (current) {
      if (current.type === 'JSXIdentifier') {
        parts.push(current.name);
        break;
      }
      if (current.type === 'JSXMemberExpression') {
        parts.push(current.property.name);
        current = current.object;
      }
    }
    return parts.reverse().join('.');
  }

  return 'Unknown';
}

/**
 * 判断 JSX name 节点是否为 Fragment。
 * 覆盖：<>  | <Fragment> | <React.Fragment>
 */
function isFragment(nameNode) {
  const name = getElementName(nameNode);
  return (
    name === 'Fragment' ||
    name === 'React.Fragment' ||
    // JSX 空标签 <> 在 Babel AST 中会变成 JSXIdentifier("Fragment")
    (nameNode.type === 'JSXIdentifier' && nameNode.name === 'Fragment')
  );
}

/* ------------------------------------------------------------------ */
/*  Babel 插件主体                                                    */
/* ------------------------------------------------------------------ */

module.exports = function babelPluginElementLocator(api, pluginOptions = {}) {
  const { types: t } = api;
  const { rootDir = process.cwd() } = pluginOptions;

  return {
    name: 'babel-plugin-element-locator',
    visitor: {
      JSXOpeningElement(jsxPath, state) {
        // ---------- 跳过 Fragment ----------
        if (isFragment(jsxPath.node.name)) return;

        // ---------- 计算唯一标识 ----------
        const elementName = getElementName(jsxPath.node.name);
        const loc = jsxPath.node.loc;
        if (!loc) return; // 没有位置信息则跳过

        // 文件路径：相对于项目根目录
        const filePath = path.relative(rootDir, state.filename || '');
        const line = loc.start.line;
        const uniqueKey = `${filePath}:${line}:${elementName}`;

        // ---------- 避免重复注入 ----------
        const alreadyHasKey = jsxPath.node.attributes.some(
          (attr) =>
            t.isJSXAttribute(attr) &&
            t.isJSXIdentifier(attr.name, { name: 'data-unique-key' })
        );
        if (alreadyHasKey) return;

        // ---------- 注入 data-unique-key ----------
        jsxPath.node.attributes.push(
          t.jsxAttribute(
            t.jsxIdentifier('data-unique-key'),
            t.stringLiteral(uniqueKey)
          )
        );
      },
    },
  };
};

// 同时支持 named export，方便 ESM / CJS 双模式引入
module.exports.default = module.exports;

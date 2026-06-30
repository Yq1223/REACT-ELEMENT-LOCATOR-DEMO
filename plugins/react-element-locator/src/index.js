/**
 * react-element-locator
 *
 * 统一入口：withElementLocator(config) → { babelPlugins, webpackPlugins }
 *
 * 功能：
 *  1. Babel 插件 —— 注入 data-unique-key（编译时唯一标识）
 *  2. Webpack 插件 —— 通过 code-inspector-plugin 注入 data-inspector 实现 IDE 跳转
 *  3. 运行时脚本 —— 右下角扩展菜单 + 元素点击弹出 Popover 录入埋点信息
 *  4. 样式覆盖插件 —— 自定义选中高亮样式
 *
 * 生产构建时传入 enabled: false 即可关闭所有注入。
 */

const path = require('path');
const elementLocatorBabelPlugin = require('./babel-plugin');
const { HighlightStylePlugin } = require('./highlight-style-plugin');

/* ------------------------------------------------------------------ */
/*  code-inspector-plugin 延迟加载（仅开发环境需要）                    */
/* ------------------------------------------------------------------ */

let CodeInspectorPlugin = null;
try {
  CodeInspectorPlugin = require('code-inspector-plugin').CodeInspectorPlugin;
} catch (_) {
  // 生产构建或未安装时忽略
}

/* ------------------------------------------------------------------ */
/*  withElementLocator                                                */
/* ------------------------------------------------------------------ */

/**
 * @param {Object}  options
 * @param {boolean} options.enabled         - 是否启用（默认 true）
 * @param {string}  [options.rootDir]       - 项目根目录（默认 process.cwd()）
 * @param {string}  [options.bundler]       - bundler 类型（默认 'webpack'）
 * @param {Object}  [options.codeInspector] - code-inspector-plugin 额外配置
 * @param {string|Object} [options.highlightStyle]
 *   - "modern"（默认） | "antd" | "default" | { margin, border, padding, content }
 * @param {Array}   [options.menuItems]
 *   - 右下角菜单项配置，格式：[{ id, label, icon, enabled }]
 *   - 默认包含 "元素定位" 和 "埋点标注"
 *
 * @returns {{ babelPlugins: Array, webpackPlugins: Array }}
 */
function withElementLocator(options = {}) {
  const {
    enabled = true,
    rootDir = process.cwd(),
    bundler = 'webpack',
    codeInspector: codeInspectorOptions = {},
    highlightStyle = 'modern',
    menuItems,
  } = options;

  const result = { babelPlugins: [], webpackPlugins: [] };

  if (!enabled) return result;

  /* ---------- Babel 插件：注入 data-unique-key ---------- */
  result.babelPlugins.push([
    elementLocatorBabelPlugin,
    { rootDir },
  ]);

  /* ---------- Webpack 插件：注入 data-inspector + IDE 跳转 ---------- */
  if (CodeInspectorPlugin) {
    result.webpackPlugins.push(
      new CodeInspectorPlugin({
        bundler,
        ...codeInspectorOptions,
      })
    );
  } else {
    console.warn(
      '[react-element-locator] code-inspector-plugin 未安装，IDE 跳转功能不可用。\n' +
      '  请运行: npm install code-inspector-plugin'
    );
  }

  /* ---------- 样式覆盖 + 运行时脚本注入 ---------- */
  const stylePluginOptions = typeof highlightStyle === 'string'
    ? { colors: highlightStyle, menuItems }
    : { colors: highlightStyle, menuItems };

  result.webpackPlugins.push(
    new HighlightStylePlugin(stylePluginOptions)
  );

  return result;
}

module.exports = { withElementLocator };
module.exports.withElementLocator = withElementLocator;

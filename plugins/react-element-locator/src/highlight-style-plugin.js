/**
 * highlight-style-plugin.js
 *
 * Webpack 插件：
 *  1. 向 HTML <head> 注入自定义高亮样式
 *  2. 向 HTML <body> 注入运行时脚本（菜单 + Popover）
 */

const fs = require('fs');
const path = require('path');

const PLUGIN_NAME = 'HighlightStylePlugin';

/* ------------------------------------------------------------------ */
/*  预设样式                                                          */
/* ------------------------------------------------------------------ */

const PRESETS = {
  modern: {
    margin:  'rgba(249, 168, 37, 0.55)',
    border:  'rgba(249, 168, 37, 0.75)',
    padding: 'rgba(137, 207, 112, 0.55)',
    content: 'rgba(64, 150, 255, 0.20)',
  },
  antd: {
    margin:  'rgba(255, 169, 64, 0.45)',
    border:  'rgba(255, 169, 64, 0.65)',
    padding: 'rgba(255, 169, 64, 0.15)',
    content: 'rgba(22, 119, 255, 0.08)',
  },
  default: {
    margin:  'rgba(255, 155, 0, 0.3)',
    border:  'rgba(255, 200, 50, 0.3)',
    padding: 'rgba(77, 200, 0, 0.3)',
    content: 'rgba(120, 170, 210, 0.7)',
  },
};

/* ------------------------------------------------------------------ */
/*  生成高亮 CSS                                                      */
/* ------------------------------------------------------------------ */

function buildHighlightCSS(colors) {
  return [
    '/* [react-element-locator] custom highlight style */',
    '',
    '.code-inspector-container .margin-overlay {',
    `  border-color: ${colors.margin} !important;`,
    '}',
    '.code-inspector-container .border-overlay {',
    `  border-color: ${colors.border} !important;`,
    '}',
    '.code-inspector-container .padding-overlay {',
    `  border-color: ${colors.padding} !important;`,
    '}',
    '.code-inspector-container .content-overlay {',
    `  background: ${colors.content} !important;`,
    '}',
    '',
    '.element-info-content {',
    '  border-radius: 6px !important;',
    '  font-size: 12px !important;',
    '  box-shadow: 0 4px 16px rgba(0,0,0,0.18) !important;',
    '}',
    '.element-name .element-title {',
    '  color: #1677ff !important;',
    '}',
    '.element-name .element-tip {',
    '  color: #8c8c8c !important;',
    '}',
    '.path-line {',
    '  color: #595959 !important;',
    '}',
    '',
    '/* 隐藏 code-inspector-plugin 原生开关（用自定义菜单替代） */',
    '.inspector-switch {',
    '  display: none !important;',
    '}',
  ].join('\n');
}

/* ------------------------------------------------------------------ */
/*  运行时脚本注入                                                     */
/* ------------------------------------------------------------------ */

function buildRuntimeScriptTag(config) {
  const scriptPath = path.resolve(__dirname, 'runtime-script.js');
  let scriptContent = '';
  try {
    scriptContent = fs.readFileSync(scriptPath, 'utf-8');
  } catch (err) {
    console.warn('[react-element-locator] runtime-script.js 未找到，跳过运行时注入。');
    return '';
  }

  const configJson = JSON.stringify(config || {});
  // 将脚本内联注入，避免外部文件加载问题
  return [
    '<script data-locator-runtime data-config=\'' + configJson.replace(/'/g, '&#39;') + '\'>',
    scriptContent,
    '</script>',
  ].join('\n');
}

/* ------------------------------------------------------------------ */
/*  Webpack 插件                                                      */
/* ------------------------------------------------------------------ */

class HighlightStylePlugin {
  /**
   * @param {Object|string} options
   *   - 字符串：预设名称
   *   - 对象：{ margin, border, padding, content } 或包含 menuItems 等扩展配置
   */
  constructor(options = 'modern') {
    if (typeof options === 'string') {
      this.colors = PRESETS[options] || PRESETS.modern;
      this.runtimeConfig = {};
    } else {
      this.colors = { ...PRESETS.modern, ...(options.colors || {}) };
      // 传递给运行时的配置（菜单项等）
      this.runtimeConfig = {
        menuItems: options.menuItems || undefined,
      };
    }
  }

  apply(compiler) {
    compiler.hooks.emit.tapAsync(PLUGIN_NAME, (compilation, cb) => {
      const styleTag = `<style data-highlight-style="react-element-locator">\n${buildHighlightCSS(this.colors)}\n</style>`;
      const scriptTag = buildRuntimeScriptTag(this.runtimeConfig);

      for (const [name, asset] of Object.entries(compilation.assets)) {
        if (!name.endsWith('.html')) continue;
        let modified = asset.source();

        // 注入样式
        if (!modified.includes('data-highlight-style')) {
          modified = modified.replace('</head>', `${styleTag}\n</head>`);
        }

        // 注入运行时脚本
        if (scriptTag && !modified.includes('data-locator-runtime')) {
          modified = modified.replace('</body>', `${scriptTag}\n</body>`);
        }

        compilation.assets[name] = {
          source: () => modified,
          size: () => modified.length,
        };
      }
      cb();
    });
  }
}

module.exports = { HighlightStylePlugin, PRESETS };

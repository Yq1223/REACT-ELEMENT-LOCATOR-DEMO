const path = require('path');
const HtmlWebpackPlugin = require('html-webpack-plugin');
const { withElementLocator } = require('./plugins/react-element-locator/src');

/* ------------------------------------------------------------------ */
/*  环境判断                                                          */
/* ------------------------------------------------------------------ */
const isDev = process.env.NODE_ENV !== 'production';

/* ------------------------------------------------------------------ */
/*  react-element-locator 配置                                       */
/* ------------------------------------------------------------------ */
const { babelPlugins: locatorBabelPlugins, webpackPlugins: locatorWebpackPlugins } =
  withElementLocator({
    enabled: isDev,                       // 生产构建自动关闭
    rootDir: __dirname,
    bundler: 'webpack',
    codeInspector: {
      // 关闭 code-inspector-plugin 的直接跳转行为
      // 由运行时脚本接管点击事件，弹出 Popover
      showSwitch: false,                 // 隐藏原生开关（用自定义菜单替代）
      autoToggle: false,                 // 不自动激活
      hideConsole: true,
    },
    highlightStyle: 'modern',            // "modern" | "antd" | "default" | 自定义
    menuItems: [
      { id: 'locator',  label: '元素定位', icon: '🔍', enabled: false },
      { id: 'tracking', label: '埋点标注', icon: '📌', enabled: false },
      // 可以继续扩展更多菜单项...
      // { id: 'perf',  label: '性能检测', icon: '⚡', enabled: false },
    ],
  });

/* ------------------------------------------------------------------ */
/*  Webpack 配置                                                      */
/* ------------------------------------------------------------------ */
module.exports = {
  mode: isDev ? 'development' : 'production',
  entry: './src/index.js',
  output: {
    path: path.resolve(__dirname, 'dist'),
    filename: 'bundle.[contenthash:8].js',
    clean: true,
  },
  devServer: {
    port: 3000,
    hot: true,
    open: false,
  },
  devtool: isDev ? 'eval-cheap-module-source-map' : 'source-map',
  module: {
    rules: [
      {
        test: /\.jsx?$/,
        exclude: /node_modules/,
        use: {
          loader: 'babel-loader',
          options: {
            presets: [
              ['@babel/preset-env', { targets: '> 1%, not dead' }],
              ['@babel/preset-react', { runtime: 'automatic' }],
            ],
            plugins: [
              // 合并 element-locator Babel 插件
              ...locatorBabelPlugins,
            ],
          },
        },
      },
      {
        test: /\.css$/,
        use: ['style-loader', 'css-loader'],
      },
    ],
  },
  resolve: {
    extensions: ['.js', '.jsx'],
  },
  plugins: [
    new HtmlWebpackPlugin({
      template: './public/index.html',
    }),
    // 合并 element-locator Webpack 插件
    ...locatorWebpackPlugins,
  ],
};

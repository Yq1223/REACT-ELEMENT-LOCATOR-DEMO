/**
 * runtime-script.js
 *
 * 注入到页面的运行时脚本，提供：
 *  1. 右下角扩展菜单面板（可扩展多个功能项）
 *  2. 点击元素弹出 Popover 录入埋点信息（替代直接跳转 IDE）
 *  3. 鼠标悬停元素高亮 + 信息提示
 *  4. 选中元素持久高亮 + Popover 箭头指向
 *
 * 通过 HTML 中的 <script data-locator-runtime> 标签注入。
 */

(function () {
  'use strict';

  /* ================================================================== */
  /*  配置（由 webpack 注入）                                            */
  /* ================================================================== */

  var SCRIPT_TAG = document.querySelector('script[data-locator-runtime]');
  var CONFIG = {};
  try {
    CONFIG = JSON.parse(SCRIPT_TAG.getAttribute('data-config') || '{}');
  } catch (_) { /* ignore */ }

  var MENU_ITEMS = CONFIG.menuItems || [
    { id: 'locator',  label: '元素定位', icon: '🔍', enabled: false },
    { id: 'tracking', label: '埋点标注', icon: '📌', enabled: false },
  ];

  /* ================================================================== */
  /*  状态                                                              */
  /* ================================================================== */

  var state = {
    locatorActive: false,   // 元素定位模式是否激活
    menuOpen: false,        // 菜单面板是否展开
    activePopover: null,    // 当前打开的 Popover DOM
    hoveredEl: null,        // 当前悬停的元素
  };

  /* ================================================================== */
  /*  样式注入                                                          */
  /* ================================================================== */

  var STYLE = '\n\
/* ---- 菜单面板 ---- */\n\
.locator-menu-panel {\n\
  position: fixed;\n\
  top: 0;\n\
  left: 0;\n\
  background: rgba(255,255,255,0.96);\n\
  backdrop-filter: blur(16px);\n\
  -webkit-backdrop-filter: blur(16px);\n\
  border-radius: 12px;\n\
  box-shadow: 0 8px 32px rgba(0,0,0,0.14), 0 0 0 1px rgba(0,0,0,0.06);\n\
  padding: 8px;\n\
  min-width: 180px;\n\
  z-index: 2147483646;\n\
  opacity: 0;\n\
  transform: translateY(8px) scale(0.96);\n\
  transition: all 0.2s cubic-bezier(0.4,0,0.2,1);\n\
  pointer-events: none;\n\
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;\n\
}\n\
.locator-menu-panel.visible {\n\
  opacity: 1;\n\
  transform: translateY(0) scale(1);\n\
  pointer-events: auto;\n\
}\n\
.locator-menu-item {\n\
  display: flex;\n\
  align-items: center;\n\
  gap: 10px;\n\
  padding: 10px 14px;\n\
  border-radius: 8px;\n\
  cursor: pointer;\n\
  font-size: 13px;\n\
  color: #1f2937;\n\
  transition: background 0.15s;\n\
  user-select: none;\n\
}\n\
.locator-menu-item:hover {\n\
  background: rgba(22,119,255,0.06);\n\
}\n\
.locator-menu-item.active {\n\
  background: rgba(22,119,255,0.1);\n\
  color: #1677ff;\n\
  font-weight: 500;\n\
}\n\
.locator-menu-item .item-icon {\n\
  font-size: 16px;\n\
  width: 20px;\n\
  text-align: center;\n\
}\n\
.locator-menu-divider {\n\
  height: 1px;\n\
  background: #f0f0f0;\n\
  margin: 4px 8px;\n\
}\n\
\n\
/* ---- 悬停高亮 ---- */\n\
.locator-hover-overlay {\n\
  position: fixed;\n\
  pointer-events: none;\n\
  z-index: 2147483644;\n\
  border: 2px solid rgba(22,119,255,0.6);\n\
  background: rgba(22,119,255,0.06);\n\
  border-radius: 3px;\n\
  transition: top 0.06s ease, left 0.06s ease, width 0.06s ease, height 0.06s ease;\n\
  opacity: 0;\n\
}\n\
.locator-hover-overlay.visible {\n\
  opacity: 1;\n\
}\n\
.locator-hover-info {\n\
  position: fixed;\n\
  pointer-events: none;\n\
  z-index: 2147483644;\n\
  background: #1677ff;\n\
  color: #fff;\n\
  font-size: 11px;\n\
  font-family: "SF Mono", "Fira Code", "Consolas", monospace;\n\
  padding: 3px 10px;\n\
  border-radius: 4px;\n\
  white-space: nowrap;\n\
  opacity: 0;\n\
  transition: opacity 0.1s;\n\
  box-shadow: 0 2px 8px rgba(22,119,255,0.3);\n\
}\n\
.locator-hover-info.visible {\n\
  opacity: 1;\n\
}\n\
\n\
/* ---- 选中元素高亮 ---- */\n\
.locator-selected-overlay {\n\
  position: absolute;\n\
  pointer-events: none;\n\
  z-index: 2147483643;\n\
  border: 2px solid #1677ff;\n\
  background: rgba(22,119,255,0.08);\n\
  border-radius: 3px;\n\
  box-shadow: 0 0 0 1px rgba(22,119,255,0.25), 0 0 16px rgba(22,119,255,0.18);\n\
  animation: locator-selected-pulse 1.5s ease-in-out infinite;\n\
}\n\
@keyframes locator-selected-pulse {\n\
  0%, 100% { box-shadow: 0 0 0 1px rgba(22,119,255,0.25), 0 0 16px rgba(22,119,255,0.18); }\n\
  50% { box-shadow: 0 0 0 2px rgba(22,119,255,0.35), 0 0 24px rgba(22,119,255,0.25); }\n\
}\n\
\n\
/* ---- Popover 箭头 ---- */\n\
.locator-popover-arrow {\n\
  position: absolute;\n\
  width: 12px;\n\
  height: 12px;\n\
  pointer-events: none;\n\
}\n\
.locator-popover-arrow::before {\n\
  content: "";\n\
  position: absolute;\n\
  width: 12px;\n\
  height: 12px;\n\
  background: rgba(255,255,255,0.98);\n\
  transform: rotate(45deg);\n\
}\n\
.locator-popover-arrow.arrow-top {\n\
  top: -6px;\n\
}\n\
.locator-popover-arrow.arrow-top::before {\n\
  top: 3px;\n\
  left: 0;\n\
  box-shadow: -2px -2px 4px rgba(0,0,0,0.06);\n\
}\n\
.locator-popover-arrow.arrow-bottom {\n\
  bottom: -6px;\n\
}\n\
.locator-popover-arrow.arrow-bottom::before {\n\
  bottom: 3px;\n\
  left: 0;\n\
  box-shadow: 2px 2px 4px rgba(0,0,0,0.06);\n\
}\n\
\n\
/* ---- Popover ---- */\n\
.locator-popover {\n\
  position: absolute;\n\
  z-index: 2147483645;\n\
  background: rgba(255,255,255,0.98);\n\
  backdrop-filter: blur(20px);\n\
  -webkit-backdrop-filter: blur(20px);\n\
  border-radius: 12px;\n\
  box-shadow: 0 12px 40px rgba(0,0,0,0.16), 0 0 0 1px rgba(0,0,0,0.06);\n\
  padding: 20px;\n\
  width: 320px;\n\
  font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;\n\
  font-size: 13px;\n\
  color: #1f2937;\n\
  animation: locator-popover-in 0.2s cubic-bezier(0.34,1.56,0.64,1);\n\
}\n\
@keyframes locator-popover-in {\n\
  from { opacity: 0; transform: scale(0.92) translateY(4px); }\n\
  to   { opacity: 1; transform: scale(1) translateY(0); }\n\
}\n\
.locator-popover-title {\n\
  font-size: 14px;\n\
  font-weight: 600;\n\
  margin-bottom: 16px;\n\
  display: flex;\n\
  align-items: center;\n\
  justify-content: space-between;\n\
}\n\
.locator-popover-close {\n\
  width: 24px;\n\
  height: 24px;\n\
  border-radius: 6px;\n\
  border: none;\n\
  background: transparent;\n\
  cursor: pointer;\n\
  font-size: 16px;\n\
  color: #9ca3af;\n\
  display: flex;\n\
  align-items: center;\n\
  justify-content: center;\n\
  transition: all 0.15s;\n\
}\n\
.locator-popover-close:hover {\n\
  background: #f3f4f6;\n\
  color: #1f2937;\n\
}\n\
.locator-popover .element-tag {\n\
  display: inline-block;\n\
  background: #f0f5ff;\n\
  color: #1677ff;\n\
  border: 1px solid #d6e4ff;\n\
  border-radius: 6px;\n\
  padding: 2px 8px;\n\
  font-family: "SF Mono", "Fira Code", monospace;\n\
  font-size: 12px;\n\
  margin-bottom: 16px;\n\
}\n\
\n\
/* ---- 表单控件 ---- */\n\
.locator-field {\n\
  margin-bottom: 14px;\n\
}\n\
.locator-field-label {\n\
  display: block;\n\
  font-size: 12px;\n\
  font-weight: 500;\n\
  color: #6b7280;\n\
  margin-bottom: 6px;\n\
}\n\
.locator-switch-row {\n\
  display: flex;\n\
  align-items: center;\n\
  justify-content: space-between;\n\
  padding: 8px 0;\n\
}\n\
.locator-switch {\n\
  position: relative;\n\
  width: 40px;\n\
  height: 22px;\n\
  background: #d1d5db;\n\
  border-radius: 11px;\n\
  cursor: pointer;\n\
  transition: background 0.2s;\n\
  border: none;\n\
  padding: 0;\n\
}\n\
.locator-switch.on {\n\
  background: #1677ff;\n\
}\n\
.locator-switch::after {\n\
  content: "";\n\
  position: absolute;\n\
  top: 2px;\n\
  left: 2px;\n\
  width: 18px;\n\
  height: 18px;\n\
  background: #fff;\n\
  border-radius: 50%;\n\
  transition: transform 0.2s;\n\
  box-shadow: 0 1px 3px rgba(0,0,0,0.15);\n\
}\n\
.locator-switch.on::after {\n\
  transform: translateX(18px);\n\
}\n\
.locator-input {\n\
  width: 100%;\n\
  padding: 8px 12px;\n\
  border: 1px solid #d9d9d9;\n\
  border-radius: 8px;\n\
  font-size: 13px;\n\
  outline: none;\n\
  transition: border-color 0.2s, box-shadow 0.2s;\n\
  box-sizing: border-box;\n\
  font-family: inherit;\n\
}\n\
.locator-input:focus {\n\
  border-color: #1677ff;\n\
  box-shadow: 0 0 0 2px rgba(22,119,255,0.1);\n\
}\n\
.locator-input::placeholder {\n\
  color: #c0c4cc;\n\
}\n\
.locator-tag-group {\n\
  display: flex;\n\
  gap: 6px;\n\
  flex-wrap: wrap;\n\
}\n\
.locator-tag {\n\
  padding: 5px 14px;\n\
  border-radius: 6px;\n\
  border: 1px solid #d9d9d9;\n\
  background: #fff;\n\
  cursor: pointer;\n\
  font-size: 12px;\n\
  font-weight: 500;\n\
  color: #4b5563;\n\
  transition: all 0.15s;\n\
  user-select: none;\n\
}\n\
.locator-tag:hover {\n\
  border-color: #1677ff;\n\
  color: #1677ff;\n\
}\n\
.locator-tag.selected {\n\
  background: #e6f4ff;\n\
  border-color: #1677ff;\n\
  color: #1677ff;\n\
}\n\
.locator-actions {\n\
  display: flex;\n\
  gap: 8px;\n\
  margin-top: 16px;\n\
}\n\
.locator-btn {\n\
  flex: 1;\n\
  padding: 8px 0;\n\
  border-radius: 8px;\n\
  border: none;\n\
  font-size: 13px;\n\
  font-weight: 500;\n\
  cursor: pointer;\n\
  transition: all 0.15s;\n\
}\n\
.locator-btn-primary {\n\
  background: #1677ff;\n\
  color: #fff;\n\
}\n\
.locator-btn-primary:hover {\n\
  background: #4096ff;\n\
}\n\
.locator-btn-ghost {\n\
  background: transparent;\n\
  color: #6b7280;\n\
  border: 1px solid #e5e7eb;\n\
}\n\
.locator-btn-ghost:hover {\n\
  background: #f9fafb;\n\
  border-color: #d1d5db;\n\
}\n\
.locator-btn-jump {\n\
  flex: 1;\n\
  padding: 8px 0;\n\
  border-radius: 8px;\n\
  border: 1px solid #1677ff;\n\
  background: rgba(22,119,255,0.04);\n\
  color: #1677ff;\n\
  font-size: 13px;\n\
  font-weight: 500;\n\
  cursor: pointer;\n\
  transition: all 0.15s;\n\
}\n\
.locator-btn-jump:hover {\n\
  background: rgba(22,119,255,0.1);\n\
}\n\
';

  var styleEl = document.createElement('style');
  styleEl.setAttribute('data-locator-style', '');
  styleEl.textContent = STYLE;
  document.head.appendChild(styleEl);

  /* ================================================================== */
  /*  工具函数                                                          */
  /* ================================================================== */

  function createElement(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'className') el.className = attrs[k];
        else if (k === 'textContent') el.textContent = attrs[k];
        else if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
        else el.setAttribute(k, attrs[k]);
      });
    }
    if (children) {
      children.forEach(function (c) {
        if (typeof c === 'string') el.appendChild(document.createTextNode(c));
        else if (c) el.appendChild(c);
      });
    }
    return el;
  }

  /* ================================================================== */
  /*  悬停 & 选中遮罩层                                                 */
  /* ================================================================== */

  var hoverOverlay = createElement('div', { className: 'locator-hover-overlay' });
  var hoverInfo = createElement('div', { className: 'locator-hover-info' });
  var selectedOverlay = createElement('div', { className: 'locator-selected-overlay' });
  selectedOverlay.style.display = 'none';

  document.body.appendChild(hoverOverlay);
  document.body.appendChild(hoverInfo);
  document.body.appendChild(selectedOverlay);

  /* ================================================================== */
  /*  右下角主按钮 + 菜单面板                                            */
  /* ================================================================== */

  // 主按钮
  var mainBtn = createElement('div', {
    className: 'locator-main-btn',
    textContent: '⚙',
    title: '开发工具',
  });
  Object.assign(mainBtn.style, {
    position: 'fixed',
    bottom: '24px',
    right: '24px',
    width: '44px',
    height: '44px',
    borderRadius: '50%',
    background: 'rgba(255,255,255,0.92)',
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    boxShadow: '0 2px 12px rgba(0,0,0,0.12), 0 0 0 1px rgba(0,0,0,0.06)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    fontSize: '20px',
    cursor: 'pointer',
    zIndex: '2147483647',
    transition: 'all 0.25s ease',
    userSelect: 'none',
  });

  // ---- 拖拽功能 ----
  var dragState = {
    dragging: false,
    moved: false,
    startX: 0,
    startY: 0,
    startLeft: 0,
    startTop: 0,
  };

  mainBtn.addEventListener('mousedown', function (e) {
    if (e.button !== 0) return;
    e.preventDefault();
    // 关闭已打开的菜单
    if (state.menuOpen) {
      state.menuOpen = false;
      menuPanel.classList.remove('visible');
      document.removeEventListener('click', closeMenuOnOutside, true);
    }
    dragState.dragging = true;
    dragState.moved = false;
    dragState.startX = e.clientX;
    dragState.startY = e.clientY;

    var rect = mainBtn.getBoundingClientRect();
    dragState.startLeft = rect.left;
    dragState.startTop = rect.top;

    mainBtn.style.bottom = 'auto';
    mainBtn.style.right = 'auto';
    mainBtn.style.left = rect.left + 'px';
    mainBtn.style.top = rect.top + 'px';
    mainBtn.style.transition = 'none';
  });

  document.addEventListener('mousemove', function (e) {
    if (!dragState.dragging) return;

    var dx = e.clientX - dragState.startX;
    var dy = e.clientY - dragState.startY;

    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      dragState.moved = true;
    }

    if (dragState.moved) {
      var newLeft = Math.max(0, Math.min(dragState.startLeft + dx, window.innerWidth - 44));
      var newTop = Math.max(0, Math.min(dragState.startTop + dy, window.innerHeight - 44));
      mainBtn.style.left = newLeft + 'px';
      mainBtn.style.top = newTop + 'px';
    }
  });

  document.addEventListener('mouseup', function () {
    if (!dragState.dragging) return;
    dragState.dragging = false;
    mainBtn.style.transition = 'all 0.25s ease';
  });

  // 菜单面板
  var menuPanel = createElement('div', { className: 'locator-menu-panel' });

  function buildMenuItems() {
    menuPanel.innerHTML = '';
    MENU_ITEMS.forEach(function (item, idx) {
      if (idx > 0) {
        menuPanel.appendChild(createElement('div', { className: 'locator-menu-divider' }));
      }
      var row = createElement('div', {
        className: 'locator-menu-item' + (item.enabled ? ' active' : ''),
        onClick: function () { toggleMenuItem(item.id); },
      }, [
        createElement('span', { className: 'item-icon', textContent: item.icon }),
        createElement('span', { textContent: item.label }),
        createElement('span', {
          textContent: item.enabled ? '✓' : '',
          style: 'margin-left:auto;font-size:12px;color:#1677ff;',
        }),
      ]);
      menuPanel.appendChild(row);
    });
  }
  buildMenuItems();

  function toggleMenuItem(id) {
    MENU_ITEMS.forEach(function (item) {
      if (item.id === id) item.enabled = !item.enabled;
    });
    buildMenuItems();
    applyMenuState();
  }

  function applyMenuState() {
    var locatorItem = MENU_ITEMS.find(function (i) { return i.id === 'locator'; });
    state.locatorActive = locatorItem ? locatorItem.enabled : false;
    updateMainBtnStyle();
    // 关闭定位时清理所有遮罩
    if (!state.locatorActive) {
      hideHover();
      closePopover();
      selectedOverlay.style.display = 'none';
    }
  }

  function updateMainBtnStyle() {
    if (state.locatorActive) {
      mainBtn.style.color = '#1677ff';
      mainBtn.style.background = 'rgba(22,119,255,0.08)';
      mainBtn.style.boxShadow = '0 2px 16px rgba(22,119,255,0.25), 0 0 0 2px rgba(22,119,255,0.35)';
    } else {
      mainBtn.style.color = '#6b7280';
      mainBtn.style.background = 'rgba(255,255,255,0.92)';
      mainBtn.style.boxShadow = '0 2px 12px rgba(0,0,0,0.12), 0 0 0 1px rgba(0,0,0,0.06)';
    }
  }

  function toggleMenu() {
    state.menuOpen = !state.menuOpen;
    if (state.menuOpen) {
      // 动态定位菜单面板到按钮附近
      var btnRect = mainBtn.getBoundingClientRect();
      var menuH = menuPanel.offsetHeight || 200;
      var menuW = menuPanel.offsetWidth || 180;

      var menuTop = btnRect.top - menuH - 8;
      if (menuTop < 8) menuTop = btnRect.bottom + 8;
      var menuLeft = btnRect.right - menuW;
      menuLeft = Math.max(8, Math.min(menuLeft, window.innerWidth - menuW - 8));

      menuPanel.style.top = menuTop + 'px';
      menuPanel.style.left = menuLeft + 'px';
    }
    menuPanel.classList.toggle('visible', state.menuOpen);
    if (state.menuOpen) {
      setTimeout(function () {
        document.addEventListener('click', closeMenuOnOutside, true);
      }, 0);
    } else {
      document.removeEventListener('click', closeMenuOnOutside, true);
    }
  }

  function closeMenuOnOutside(e) {
    if (!menuPanel.contains(e.target) && e.target !== mainBtn) {
      state.menuOpen = false;
      menuPanel.classList.remove('visible');
      document.removeEventListener('click', closeMenuOnOutside, true);
    }
  }

  mainBtn.addEventListener('click', function (e) {
    if (dragState.moved) return;
    e.stopPropagation();
    toggleMenu();
  });

  mainBtn.addEventListener('mouseenter', function () {
    mainBtn.style.transform = 'scale(1.06)';
    mainBtn.style.boxShadow = state.locatorActive
      ? '0 4px 24px rgba(22,119,255,0.35), 0 0 0 2px rgba(22,119,255,0.45)'
      : '0 4px 20px rgba(0,0,0,0.18), 0 0 0 1px rgba(22,119,255,0.2)';
  });
  mainBtn.addEventListener('mouseleave', function () {
    mainBtn.style.transform = 'scale(1)';
    updateMainBtnStyle();
  });

  document.body.appendChild(mainBtn);
  document.body.appendChild(menuPanel);

  /* ================================================================== */
  /*  鼠标悬停高亮                                                       */
  /* ================================================================== */

  function hideHover() {
    state.hoveredEl = null;
    hoverOverlay.classList.remove('visible');
    hoverInfo.classList.remove('visible');
  }

  function showHover(targetEl) {
    var rect = targetEl.getBoundingClientRect();

    // 定位高亮框
    hoverOverlay.style.top = rect.top + 'px';
    hoverOverlay.style.left = rect.left + 'px';
    hoverOverlay.style.width = rect.width + 'px';
    hoverOverlay.style.height = rect.height + 'px';
    hoverOverlay.classList.add('visible');

    // 解析元素信息
    var uniqueKey = targetEl.getAttribute('data-unique-key') || '';
    var parts = uniqueKey.split(':');
    var elemName = parts[2] || targetEl.tagName.toLowerCase();
    var filePath = parts[0] || '';
    var line = parts[1] || '';
    hoverInfo.textContent = '<' + elemName + '>  ' + filePath + ':' + line;

    // 定位信息标签（默认在元素上方，空间不够则放下方）
    var infoTop = rect.top - 26;
    if (infoTop < 4) infoTop = rect.bottom + 6;
    hoverInfo.style.top = infoTop + 'px';

    var infoLeft = rect.left;
    // 防止右溢出
    var infoWidth = hoverInfo.offsetWidth || 120;
    if (infoLeft + infoWidth > window.innerWidth - 8) {
      infoLeft = window.innerWidth - infoWidth - 8;
    }
    hoverInfo.style.left = Math.max(4, infoLeft) + 'px';
    hoverInfo.classList.add('visible');

    state.hoveredEl = targetEl;
  }

  document.addEventListener('mouseover', function (e) {
    if (!state.locatorActive) return;
    // Popover 打开时不显示悬停
    if (state.activePopover) return;

    var target = e.target.closest('[data-unique-key]');
    if (!target) {
      hideHover();
      return;
    }

    // 同一元素不重复处理
    if (state.hoveredEl === target) return;

    showHover(target);
  }, true);

  document.addEventListener('mouseout', function (e) {
    if (!state.locatorActive) return;
    if (!state.hoveredEl) return;

    var target = e.target.closest('[data-unique-key]');
    if (!target) return;

    // 移动到子元素时不隐藏
    var related = e.relatedTarget;
    if (related && target.contains(related)) return;

    hideHover();
  }, true);

  /* ================================================================== */
  /*  Popover — 埋点信息录入                                            */
  /* ================================================================== */

  var trackingData = {};

  function closePopover() {
    if (state.activePopover) {
      state.activePopover.remove();
      state.activePopover = null;
    }
    selectedOverlay.style.display = 'none';
  }

  function showPopover(targetEl) {
    closePopover();
    hideHover();

    var uniqueKey = targetEl.getAttribute('data-unique-key');
    if (!uniqueKey) return;

    var parts = uniqueKey.split(':');
    var filePath = parts[0] || '';
    var line = parts[1] || '';
    var elemName = parts[2] || '';

    var existing = trackingData[uniqueKey] || {};

    // Popover 容器
    var popover = createElement('div', { className: 'locator-popover' });

    var rect = targetEl.getBoundingClientRect();
    var scrollTop = window.pageYOffset || document.documentElement.scrollTop;
    var scrollLeft = window.pageXOffset || document.documentElement.scrollLeft;

    // 先加入 DOM 隐藏测量宽度
    popover.style.visibility = 'hidden';
    document.body.appendChild(popover);
    var popW = popover.offsetWidth || 320;
    var popH = popover.offsetHeight || 300;

    // 计算位置（优先下方，空间不够放上方）
    var popoverBelow = true;
    var top = rect.bottom + scrollTop + 12; // 留出箭头空间
    if (top + popH > scrollTop + window.innerHeight) {
      top = rect.top + scrollTop - popH - 12;
      popoverBelow = false;
    }
    var left = rect.left + scrollLeft + (rect.width - popW) / 2;
    left = Math.max(scrollLeft + 8, Math.min(left, scrollLeft + window.innerWidth - popW - 8));

    popover.style.top = top + 'px';
    popover.style.left = left + 'px';
    popover.style.visibility = '';

    // ---- 箭头 ----
    var arrow = createElement('div', {
      className: 'locator-popover-arrow ' + (popoverBelow ? 'arrow-top' : 'arrow-bottom'),
    });
    var targetCenterX = rect.left + scrollLeft + rect.width / 2;
    var arrowLeft = targetCenterX - left;
    arrowLeft = Math.max(16, Math.min(arrowLeft, popW - 16));
    arrow.style.left = arrowLeft + 'px';
    popover.appendChild(arrow);

    // ---- 选中元素高亮 ----
    var scrollTop2 = scrollTop; // 捕获到闭包
    var scrollLeft2 = scrollLeft;
    selectedOverlay.style.top = (rect.top + scrollTop2) + 'px';
    selectedOverlay.style.left = (rect.left + scrollLeft2) + 'px';
    selectedOverlay.style.width = rect.width + 'px';
    selectedOverlay.style.height = rect.height + 'px';
    selectedOverlay.style.display = 'block';

    // ---- 标题 ----
    var titleRow = createElement('div', { className: 'locator-popover-title' }, [
      createElement('span', { textContent: '📌 埋点标注' }),
      createElement('button', {
        className: 'locator-popover-close',
        textContent: '✕',
        onClick: closePopover,
      }),
    ]);
    popover.appendChild(titleRow);

    // ---- 元素标签 ----
    popover.appendChild(createElement('div', {
      className: 'element-tag',
      textContent: '<' + elemName + '>  ' + filePath + ':' + line,
    }));

    // ---- 是否为任务埋点 Switch ----
    var isTask = !!existing.isTask;

    var switchLabel = createElement('span', {
      className: 'locator-field-label',
      textContent: '是否为任务埋点',
      style: 'margin-bottom:0;',
    });
    var switchBtn = createElement('button', {
      className: 'locator-switch' + (isTask ? ' on' : ''),
    });
    var switchRow = createElement('div', { className: 'locator-switch-row' }, [
      switchLabel,
      switchBtn,
    ]);
    popover.appendChild(switchRow);

    // ---- 任务埋点区域 ----
    var taskSection = createElement('div', {
      style: isTask ? '' : 'display:none;',
    });

    var nodeTypeLabel = createElement('span', {
      className: 'locator-field-label',
      textContent: '节点类型',
    });
    var selectedNodeType = existing.nodeType || 'Start';
    var nodeTypes = ['Start', 'Doing', 'End'];
    var tagGroup = createElement('div', { className: 'locator-tag-group' });
    var nodeTypeButtons = [];
    nodeTypes.forEach(function (nt) {
      var btn = createElement('div', {
        className: 'locator-tag' + (selectedNodeType === nt ? ' selected' : ''),
        textContent: nt,
        'data-node-type': nt,
        onClick: function () {
          selectedNodeType = nt;
          nodeTypeButtons.forEach(function (b) {
            b.classList.toggle('selected', b.getAttribute('data-node-type') === nt);
          });
        },
      });
      nodeTypeButtons.push(btn);
      tagGroup.appendChild(btn);
    });
    taskSection.appendChild(createElement('div', { className: 'locator-field' }, [
      nodeTypeLabel,
      tagGroup,
    ]));

    var taskTypeLabel = createElement('span', {
      className: 'locator-field-label',
      textContent: '任务类型',
    });
    var taskTypeInput = createElement('input', {
      className: 'locator-input',
      type: 'text',
      placeholder: '例如：click / pageview / submit',
      value: existing.taskType || '',
    });
    taskSection.appendChild(createElement('div', { className: 'locator-field' }, [
      taskTypeLabel,
      taskTypeInput,
    ]));

    popover.appendChild(taskSection);

    // ---- 非任务埋点区域 ----
    var noteSection = createElement('div', {
      style: isTask ? 'display:none;' : '',
    });
    var noteLabel = createElement('span', {
      className: 'locator-field-label',
      textContent: '埋点信息',
    });
    var noteInput = createElement('textarea', {
      className: 'locator-input',
      placeholder: '请输入埋点描述信息...',
      rows: '3',
      value: existing.note || '',
      style: 'resize:vertical;min-height:60px;',
    });
    noteSection.appendChild(createElement('div', { className: 'locator-field' }, [
      noteLabel,
      noteInput,
    ]));
    popover.appendChild(noteSection);

    // ---- Switch 切换逻辑 ----
    switchBtn.addEventListener('click', function () {
      isTask = !isTask;
      switchBtn.classList.toggle('on', isTask);
      taskSection.style.display = isTask ? '' : 'none';
      noteSection.style.display = isTask ? 'none' : '';
    });

    // ---- 操作按钮 ----
    var actions = createElement('div', { className: 'locator-actions' });

    var jumpBtn = createElement('button', {
      className: 'locator-btn-jump',
      textContent: '↗ 跳转 IDE',
      onClick: function () {
        closePopover();
        triggerIDEJump(targetEl);
      },
    });

    var saveBtn = createElement('button', {
      className: 'locator-btn locator-btn-primary',
      textContent: '保存',
      onClick: function () {
        var data = { isTask: isTask };
        if (isTask) {
          data.nodeType = selectedNodeType;
          data.taskType = taskTypeInput.value.trim();
        } else {
          data.note = noteInput.value.trim();
        }
        trackingData[uniqueKey] = data;

        targetEl.setAttribute('data-tracking-set', 'true');

        window.dispatchEvent(new CustomEvent('locator-tracking-save', {
          detail: { uniqueKey: uniqueKey, data: data },
        }));

        closePopover();
      },
    });

    var cancelBtn = createElement('button', {
      className: 'locator-btn locator-btn-ghost',
      textContent: '取消',
      onClick: closePopover,
    });

    actions.appendChild(jumpBtn);
    actions.appendChild(cancelBtn);
    actions.appendChild(saveBtn);
    popover.appendChild(actions);

    // 点击 Popover 外部关闭
    setTimeout(function () {
      document.addEventListener('mousedown', closeOnOutside);
    }, 0);

    function closeOnOutside(e) {
      if (state.activePopover && !state.activePopover.contains(e.target)) {
        closePopover();
        document.removeEventListener('mousedown', closeOnOutside);
      }
    }

    state.activePopover = popover;
  }

  /* ================================================================== */
  /*  触发 IDE 跳转（模拟 code-inspector-plugin 行为）                   */
  /* ================================================================== */

  function triggerIDEJump(el) {
    var filePath, line, column;

    // 优先读取 code-inspector-plugin 注入的属性
    // data-insp-path 格式: fullPath:line:column:elementName
    var inspAttr = el.getAttribute('data-insp-path');
    if (inspAttr) {
      var parts = inspAttr.split(':');
      // 最后三段是 line:column:name，再往前都是 path（path 可能含冒号，如 Windows 盘符 C:）
      line = parts[parts.length - 3];
      column = parts[parts.length - 2];
      var name = parts[parts.length - 1];
      filePath = parts.slice(0, parts.length - 3).join(':');
    }

    // fallback: 从 data-unique-key 解析（格式: filePath:line:elementName）
    if (!filePath) {
      var uniqueKey = el.getAttribute('data-unique-key');
      if (uniqueKey) {
        var ukParts = uniqueKey.split(':');
        filePath = ukParts[0] || '';
        line = ukParts[1] || '';
        column = '1';
      }
    }

    if (!filePath || !line) return;

    // 方式1：通过 code-inspector-plugin 本地服务打开 IDE（默认端口 5678）
    var port = 5678;
    var queryUrl = 'http://localhost:' + port + '/?file=' + encodeURIComponent(filePath) + '&line=' + line + '&column=' + (column || '1');
    var xhr = new XMLHttpRequest();
    xhr.open('GET', queryUrl, true);
    xhr.send();
    xhr.addEventListener('error', function () {
      // 方式2：尝试 vscode:// 协议
      var vscodeUrl = 'vscode://file/' + filePath + ':' + line + ':' + (column || '1');
      window.open(vscodeUrl, '_blank');
    });
  }

  /* ================================================================== */
  /*  元素点击拦截                                                      */
  /* ================================================================== */

  document.addEventListener('click', function (e) {
    if (!state.locatorActive) return;

    var target = e.target.closest('[data-unique-key]');
    if (!target) return;

    e.preventDefault();
    e.stopPropagation();
    e.stopImmediatePropagation();

    showPopover(target);
  }, true);

  /* ================================================================== */
  /*  导出 API（方便外部扩展）                                           */
  /* ================================================================== */

  window.__locator = {
    state: state,
    trackingData: trackingData,
    showPopover: showPopover,
    closePopover: closePopover,
    getMenuItems: function () { return MENU_ITEMS; },
    addMenuItem: function (item) {
      MENU_ITEMS.push(item);
      buildMenuItems();
    },
  };

})();

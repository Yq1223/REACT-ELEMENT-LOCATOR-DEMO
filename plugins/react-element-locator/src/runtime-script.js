/**
 * runtime-script.js
 *
 * 注入到页面的运行时脚本，提供：
 *  1. 右下角扩展菜单面板（可扩展多个功能项）
 *  2. 点击元素弹出 Popover 录入埋点信息（替代直接跳转 IDE）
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
    { id: 'locator',  label: '元素定位', icon: '🔍', enabled: true },
    { id: 'tracking', label: '埋点标注', icon: '📌', enabled: true },
  ];

  /* ================================================================== */
  /*  状态                                                              */
  /* ================================================================== */

  var state = {
    locatorActive: false,   // 元素定位模式是否激活
    menuOpen: false,        // 菜单面板是否展开
    activePopover: null,    // 当前打开的 Popover DOM
  };

  /* ================================================================== */
  /*  样式注入                                                          */
  /* ================================================================== */

  var STYLE = '\n\
/* ---- 菜单面板 ---- */\n\
.locator-menu-panel {\n\
  position: fixed;\n\
  bottom: 76px;\n\
  right: 24px;\n\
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
  /*  右下角主按钮 + 菜单面板                                            */
  /* ================================================================== */

  // 主按钮（复用 code-inspector-plugin 的 .inspector-switch 或自建）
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
    menuPanel.classList.toggle('visible', state.menuOpen);
    if (state.menuOpen) {
      // 点击外部关闭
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
    e.stopPropagation();
    toggleMenu();
  });

  // hover 效果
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
  /*  Popover — 埋点信息录入                                            */
  /* ================================================================== */

  var trackingData = {}; // 存储所有埋点数据

  function closePopover() {
    if (state.activePopover) {
      state.activePopover.remove();
      state.activePopover = null;
    }
  }

  function showPopover(targetEl) {
    closePopover();

    var uniqueKey = targetEl.getAttribute('data-unique-key');
    if (!uniqueKey) return;

    var parts = uniqueKey.split(':');
    var filePath = parts[0] || '';
    var line = parts[1] || '';
    var elemName = parts[2] || '';

    // 已有数据回填
    var existing = trackingData[uniqueKey] || {};

    // Popover 容器
    var popover = createElement('div', { className: 'locator-popover' });

    // 定位：挂在 targetEl 上
    var rect = targetEl.getBoundingClientRect();
    var scrollTop = window.pageYOffset || document.documentElement.scrollTop;
    var scrollLeft = window.pageXOffset || document.documentElement.scrollLeft;

    // 先加入 DOM 隐藏测量宽度
    popover.style.visibility = 'hidden';
    document.body.appendChild(popover);
    var popW = popover.offsetWidth || 320;
    var popH = popover.offsetHeight || 300;

    // 计算位置（优先下方，空间不够放上方）
    var top = rect.bottom + scrollTop + 8;
    if (top + popH > scrollTop + window.innerHeight) {
      top = rect.top + scrollTop - popH - 8;
    }
    var left = rect.left + scrollLeft + (rect.width - popW) / 2;
    left = Math.max(scrollLeft + 8, Math.min(left, scrollLeft + window.innerWidth - popW - 8));

    popover.style.top = top + 'px';
    popover.style.left = left + 'px';
    popover.style.visibility = '';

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

    // 节点类型选择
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

    // 任务类型输入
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

    // 跳转 IDE 按钮
    var jumpBtn = createElement('button', {
      className: 'locator-btn-jump',
      textContent: '↗ 跳转 IDE',
      onClick: function () {
        // 触发 code-inspector-plugin 的跳转
        closePopover();
        triggerIDEJump(targetEl);
      },
    });

    // 保存按钮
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

        // 标记已标注
        targetEl.setAttribute('data-tracking-set', 'true');

        // 自定义事件，方便外部监听
        window.dispatchEvent(new CustomEvent('locator-tracking-save', {
          detail: { uniqueKey: uniqueKey, data: data },
        }));

        closePopover();
      },
    });

    // 取消按钮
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
    // code-inspector-plugin 通过 data-inspector 属性跳转
    // 如果存在，触发其内置行为
    var inspectorAttr = el.getAttribute('data-inspector');
    if (inspectorAttr) {
      // 构造跳转 URL
      try {
        var info = JSON.parse(inspectorAttr);
        var url = 'vscode://file/' + info.path + ':' + info.line;
        window.open(url, '_blank');
      } catch (_) {
        // fallback: 触发 click 让 code-inspector-plugin 处理
        el.click();
      }
    }
  }

  /* ================================================================== */
  /*  元素点击拦截                                                      */
  /* ================================================================== */

  document.addEventListener('click', function (e) {
    if (!state.locatorActive) return;

    // 找到最近的有 data-unique-key 的元素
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

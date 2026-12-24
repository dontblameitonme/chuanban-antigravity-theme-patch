/**
 * user/custom.js — 用户/对方 Agent 专属前端扩展钩子
 * 在 core/runtime.js 执行完毕后于独立 try/catch 沙箱中调用。
 *
 * 当前配置：
 * 1. 剥离 core/theme.css 中的全部字体与排版覆盖，保留 Antigravity 原生默认字体；
 * 2. 剥离 core/theme.css 中的底部输入框（composer / send-button / voice-live-pill）样式覆盖，恢复原生默认输入框样式；
 * 3. 保留主题配色以及模型选择右侧的实时指标胶囊布局与样式。
 */
((ctx) => {
  const FONT_PROPS = [
    '--vscode-font-family',
    '--vscode-editor-font-family',
    '--terminal-font-family',
    '--editor-font-family',
    '--font-sans',
    '--font-mono',
    '--default-font-family',
    '--default-mono-font-family',
    '--font-family',
    '--sdk-font-family',
    '--sdk-font-family-mono',
    '--sdk-comment-font-family',
    '--font-weight-light',
    '--font-weight-normal',
    '--font-weight-medium',
    '--font-weight-semibold',
    '--font-weight-bold',
    '--font-weight-black',
    '--agy-gsf-h1-wght',
    '--agy-gsf-h3-wght',
    '--agy-gsf-bold-wght',
    '--agy-gsf-italic',
    '--agy-gsf-slnt',
    '--ag-chat-font-size',
    'font-family',
    'font-variation-settings',
    'font-weight',
    'font-style',
    'font-size',
    'font-variant-numeric',
    'letter-spacing',
    'line-height',
    '-webkit-font-smoothing'
  ];

  const COMPOSER_RULE_RE = /agentSidePanelInputBox|surface-composer|send-button|voice-live-pill|input-cancel-button/;

  function isMetricsRule(sel) {
    return (
      sel.includes('#ag-live-metrics-pill') ||
      sel.includes('#ag-live-metrics-tooltip') ||
      sel.includes('data-ag-row-mode')
    );
  }

  function stripCustomOverrides(container) {
    const rules = container && container.cssRules;
    if (!rules) return false;
    let changed = false;
    for (let i = rules.length - 1; i >= 0; i--) {
      const rule = rules[i];
      if (rule.type === CSSRule.FONT_FACE_RULE) {
        container.deleteRule(i);
        changed = true;
        continue;
      }
      if (rule.type === CSSRule.STYLE_RULE && rule.style) {
        const sel = rule.selectorText || '';
        if (isMetricsRule(sel)) {
          continue;
        }
        if (COMPOSER_RULE_RE.test(sel)) {
          container.deleteRule(i);
          changed = true;
          continue;
        }
        for (let j = 0; j < FONT_PROPS.length; j++) {
          if (rule.style.getPropertyValue(FONT_PROPS[j])) {
            rule.style.removeProperty(FONT_PROPS[j]);
            changed = true;
          }
        }
        if ((rule.style.getPropertyValue('animation') || '').includes('ag-xterm-probe')) {
          rule.style.removeProperty('animation');
          changed = true;
        }
        if (rule.cssRules && rule.cssRules.length > 0 && stripCustomOverrides(rule)) {
          changed = true;
        }
        if (rule.style.length === 0 && (!rule.cssRules || rule.cssRules.length === 0)) {
          container.deleteRule(i);
          changed = true;
        }
        continue;
      }
      if (rule.cssRules) {
        if (stripCustomOverrides(rule)) changed = true;
        if (rule.cssRules.length === 0) {
          container.deleteRule(i);
          changed = true;
        }
      }
    }
    return changed;
  }

  function cleanFontFaces() {
    const ffStyle = document.getElementById('ag-font-faces');
    if (ffStyle) {
      ffStyle.disabled = true;
      if (ffStyle.sheet) {
        try {
          while (ffStyle.sheet.cssRules.length > 0) {
            ffStyle.sheet.deleteRule(0);
          }
        } catch {}
      }
      ffStyle.textContent = '';
    }
  }

  function applyCleanOverrides() {
    cleanFontFaces();
    const baseStyle = document.getElementById('ag-custom-fonts');
    if (!baseStyle || !baseStyle.sheet || baseStyle.dataset.agUserStripped === '1') return;
    if (stripCustomOverrides(baseStyle.sheet)) {
      const strippedCss = Array.from(baseStyle.sheet.cssRules)
        .map((r) => r.cssText)
        .join('\n');
      baseStyle.textContent = strippedCss;
    }
    baseStyle.dataset.agUserStripped = '1';
  }

  applyCleanOverrides();
  if (typeof window.__ag_sync_xterm_fonts_fn === 'function') {
    try {
      window.__ag_sync_xterm_fonts_fn(true);
    } catch {}
  }

  function translateSidebarTokenLabel() {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeValue && node.nodeValue.trim() === 'Token 统计') {
        node.nodeValue = node.nodeValue.replace('Token 统计', 'Token Analytics');
      }
    }
  }
  translateSidebarTokenLabel();

  function fmtTok(n) {
    const v = Number(n) || 0;
    if (v < 1000) return String(Math.round(v));
    if (v < 10000) return (v / 1000).toFixed(1) + 'k';
    if (v < 1000000) return Math.round(v / 1000) + 'k';
    return (v / 1000000).toFixed(2) + 'M';
  }

  function enrichMetricsPayload(payload) {
    if (!payload || !payload.hasData || !payload.quotaUsageTotals || typeof payload.tooltipHtml !== 'string') {
      return payload;
    }
    if (payload.tooltipHtml.includes('data-ag-user-tok-row')) {
      return payload;
    }
    const q = payload.quotaUsageTotals;
    const rowHtml =
      `<div class="ag-tt-row" data-ag-user-tok-row="1">` +
      `<span class="ag-tt-lbl">Session Tokens</span>` +
      `<span class="ag-tt-val">New <b>${fmtTok(q.inTok)}</b> · Cache <b>${fmtTok(q.cacheTok)}</b> · Out <b>${fmtTok(q.billedOut)}</b></span>` +
      `</div>`;
    payload.tooltipHtml += rowHtml;
    return payload;
  }

  const origRenderMetrics = typeof window.__ag_render_metrics === 'function' ? window.__ag_render_metrics : null;
  if (origRenderMetrics && !origRenderMetrics.__agUserEnriched) {
    const wrapped = function (payload) {
      enrichMetricsPayload(payload);
      return origRenderMetrics.apply(this, arguments);
    };
    wrapped.__agUserEnriched = true;
    wrapped.__agOrig = origRenderMetrics;
    window.__ag_render_metrics = wrapped;
  }

  if (window.__ag_metrics_by_id && typeof window.__ag_metrics_by_id === 'object') {
    for (const cid of Object.keys(window.__ag_metrics_by_id)) {
      enrichMetricsPayload(window.__ag_metrics_by_id[cid]);
    }
  }
  if (window.__ag_last_metrics) {
    enrichMetricsPayload(window.__ag_last_metrics);
    if (typeof window.__ag_render_metrics === 'function') {
      window.__ag_render_metrics(window.__ag_last_metrics);
    }
  }

  ctx.onCleanup(() => {
    const baseStyle = document.getElementById('ag-custom-fonts');
    if (baseStyle) {
      delete baseStyle.dataset.agUserStripped;
    }
    if (window.__ag_render_metrics && window.__ag_render_metrics.__agOrig) {
      window.__ag_render_metrics = window.__ag_render_metrics.__agOrig;
    }
  });
})(ctx);

/**
 * user/custom.js — 用户专属前端扩展钩子
 * 在 core/runtime.js 执行完毕后于独立 try/catch 沙箱中调用。
 *
 * 当前配置：
 * 1. 剥离 core/theme.css 与 #ag-font-faces 中的全部字体与排版覆盖，保留 Antigravity 原生默认字体；
 * 2. 剥离底部输入框（composer / send-button / voice-live-pill）样式覆盖，恢复原生默认输入框样式；
 * 3. 将侧边栏 Token 统计入口实时统一为英文 "Token Analytics"；
 * 4. 参考 WhiteBr1ck/agy-powertools 的清爽信息架构，将右侧指标胶囊拆分为独立的
 *    [ Context % ] 与 [ Speed tok/s ] 两个 12px system-ui 胶囊及各自的独立悬停卡片
 *    （含分段上下文拆解、缓存复用条、会话累计 Token 总量、思考/正文比例条及会话内吞吐/缓存趋势曲线）。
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

  // ============================================================================
  // agy-powertools 风格独立双胶囊与独立浮窗卡片（Context + Session Stats）
  // 保持右侧挂载位置、纯英文 UI、12px system-ui 字体与 Claude 加深暖暗色配色
  // ============================================================================
  const POPOVER_ID = 'ag-pt-popover';
  const HISTORY_STORE_KEY = 'ag_pt_spark_history_v1';
  const MAX_HISTORY = 16;

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtTok(n) {
    const v = Number(n) || 0;
    if (v < 1000) return String(Math.round(v));
    if (v < 10000) return (v / 1000).toFixed(1) + 'k';
    if (v < 1000000) return Math.round(v / 1000) + 'k';
    return (v / 1000000).toFixed(2) + 'M';
  }

  function parseTokValue(raw) {
    if (!raw) return 0;
    const m = String(raw).trim().match(/([0-9.]+)\s*([kKmM])?/);
    if (!m) return 0;
    const n = parseFloat(m[1]);
    if (!Number.isFinite(n)) return 0;
    const u = (m[2] || '').toLowerCase();
    if (u === 'm') return n * 1000000;
    if (u === 'k') return n * 1000;
    return n;
  }

  function loadHistoryMap() {
    try {
      const raw = sessionStorage.getItem(HISTORY_STORE_KEY);
      if (raw) {
        const obj = JSON.parse(raw);
        if (obj && typeof obj === 'object') return obj;
      }
    } catch {}
    return {};
  }

  function saveHistoryMap(map) {
    try {
      sessionStorage.setItem(HISTORY_STORE_KEY, JSON.stringify(map));
    } catch {}
  }

  const historyMap = loadHistoryMap();

  // Official Account Quota state (queried on-demand via core's agy usage binding)
  const quotaState = {
    loading: false,
    groups: null,
    errorCode: null,
    error: null,
    fetchedAt: 0,
    reqId: null
  };

  function fmtResetCountdown(resetSec) {
    const sec = Number(resetSec) || 0;
    if (sec <= 0) return '';
    const diff = Math.max(0, Math.round(sec - Date.now() / 1000));
    if (diff <= 0) return 'now';
    const d = Math.floor(diff / 86400);
    const h = Math.floor((diff % 86400) / 3600);
    const m = Math.floor((diff % 3600) / 60);
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    return `${Math.max(1, m)}m`;
  }

  function quotaTier(pct) {
    if (pct < 20) return 'crit';
    if (pct < 50) return 'warn';
    return 'ok';
  }

  function fmtQuotaAge(ms) {
    if (!ms) return '';
    const diff = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (diff < 10) return 'just now';
    if (diff < 60) return `${diff}s ago`;
    const m = Math.floor(diff / 60);
    if (m < 60) return `${m}m ago`;
    return `${Math.floor(m / 60)}h ago`;
  }

  function renderQuotaSectionHtml() {
    let bodyHtml = '';
    if (quotaState.loading) {
      bodyHtml = `<div class="ag-pt-quota-note">Querying official agy CLI…</div>`;
    } else if (Array.isArray(quotaState.groups) && quotaState.groups.length > 0) {
      bodyHtml = quotaState.groups
        .map((g) => {
          const title = esc(g.displayName || g.poolKey || g.name || 'Quota');
          const sortedBuckets = (Array.isArray(g.buckets) ? g.buckets.slice() : []).sort((a, b) => {
            const ord = (x) => {
              const w = String(x && x.window || '').toLowerCase();
              return w === '5h' ? 0 : w === 'weekly' ? 1 : 2;
            };
            return ord(a) - ord(b);
          });
          const rows = sortedBuckets
            .map((b) => {
              const frac = b.remainingFraction;
              const pct = frac != null && Number.isFinite(Number(frac)) ? Math.round(Number(frac) * 100) : null;
              const wRaw = String(b.window || '').toLowerCase();
              const winLbl = wRaw === '5h' ? '5h' : wRaw === 'weekly' ? 'Week' : esc(b.window || 'Limit');
              const tier = pct == null ? 'ok' : quotaTier(pct);
              const fillW = pct == null ? 0 : Math.max(0, Math.min(100, pct));
              const resetStr = fmtResetCountdown(b.resetSec);
              return (
                `<div class="ag-pt-quota-bar-row">` +
                `<span class="ag-pt-quota-win">${winLbl}</span>` +
                `<span class="ag-pt-quota-track"><span class="ag-pt-quota-fill ag-pt-q-${tier}" style="width:${fillW}%"></span></span>` +
                `<span class="ag-pt-quota-pct">${pct == null ? '—' : pct + '%'}</span>` +
                `<span class="ag-pt-quota-reset">${esc(resetStr)}</span>` +
                `</div>`
              );
            })
            .join('');
          return `<div class="ag-pt-quota-pool"><div class="ag-pt-quota-pool-name">${title}</div>${rows}</div>`;
        })
        .join('');
    } else if (quotaState.errorCode === 'cli_not_found') {
      bodyHtml = `<div class="ag-pt-quota-note">Official agy CLI not installed. Install it from Antigravity command palette, then click Retry.</div>`;
    } else if (quotaState.errorCode === 'cli_not_logged_in') {
      bodyHtml = `<div class="ag-pt-quota-note">agy CLI not signed in. Sign in via terminal, then click Retry.</div>`;
    } else if (quotaState.errorCode === 'cli_outdated') {
      bodyHtml = `<div class="ag-pt-quota-note">agy CLI outdated (&gt;= 1.5.22 required). Run agy update.</div>`;
    } else if (quotaState.errorCode) {
      bodyHtml = `<div class="ag-pt-quota-note">${esc(quotaState.error || 'Quota unavailable. Click Retry.')}</div>`;
    } else {
      bodyHtml = `<div class="ag-pt-quota-note">Click Refresh to query live remaining quota.</div>`;
    }

    const btnLabel = quotaState.loading ? '…' : quotaState.errorCode ? 'Retry' : quotaState.groups ? '↻' : 'Query';
    const ageStr = !quotaState.loading && quotaState.groups && quotaState.fetchedAt ? fmtQuotaAge(quotaState.fetchedAt) : '';
    return (
      `<div class="ag-pt-quota-wrap">` +
      `<div class="ag-pt-sub-hdr"><span>Account Quota${ageStr ? `<span class="ag-pt-quota-age">${esc(ageStr)}</span>` : ''}</span><button type="button" class="ag-pt-quota-btn" data-ag-pt-quota-refresh="1"${quotaState.loading ? ' disabled' : ''}>${btnLabel}</button></div>` +
      bodyHtml +
      `</div>`
    );
  }

  function triggerQuotaQuery(force = false) {
    if (quotaState.loading) return;
    const now = Date.now();
    const minAge = quotaState.errorCode === 'cli_not_found' ? 300000 : 30000;
    if (!force && quotaState.fetchedAt > 0 && now - quotaState.fetchedAt < minAge) return;
    if (typeof window.__agQueryOfficialQuota !== 'function') {
      quotaState.errorCode = 'binding_unavailable';
      quotaState.error = 'Quota binding unavailable';
      quotaState.fetchedAt = now;
      if (activeKind === 'stats' && activeAnchor && popoverEl.classList.contains('ag-pt-open')) {
        renderPopoverContent('stats', chipDataMap.get(activeAnchor));
        positionPopover(activeAnchor);
      }
      return;
    }
    const reqId = `ptq-${now}-${Math.random().toString(36).slice(2, 6)}`;
    quotaState.loading = true;
    quotaState.reqId = reqId;
    if (activeKind === 'stats' && activeAnchor && popoverEl.classList.contains('ag-pt-open')) {
      renderPopoverContent('stats', chipDataMap.get(activeAnchor));
      positionPopover(activeAnchor);
    }
    try {
      window.__agQueryOfficialQuota(reqId);
    } catch (e) {
      quotaState.loading = false;
      quotaState.errorCode = 'cli_error';
      quotaState.error = String(e && e.message ? e.message : e);
      quotaState.fetchedAt = Date.now();
    }
  }

  const origQuotaResult = typeof window.__ag_on_official_quota_result === 'function' ? window.__ag_on_official_quota_result : null;
  if (!origQuotaResult || !origQuotaResult.__agPtQuotaWrapped) {
    const wrappedQuota = function (payload) {
      if (payload && typeof payload === 'object') {
        const isOurs = payload.reqId && payload.reqId === quotaState.reqId;
        if (isOurs || (payload.ok && Array.isArray(payload.groups) && payload.groups.length > 0)) {
          quotaState.loading = false;
          quotaState.fetchedAt = Date.now();
          if (payload.ok && Array.isArray(payload.groups) && payload.groups.length > 0) {
            quotaState.groups = payload.groups;
            quotaState.errorCode = null;
            quotaState.error = null;
          } else if (isOurs) {
            quotaState.errorCode = payload.errorCode || 'cli_error';
            quotaState.error = payload.error || null;
          }
          if (activeKind === 'stats' && activeAnchor && popoverEl.classList.contains('ag-pt-open')) {
            renderPopoverContent('stats', chipDataMap.get(activeAnchor));
            positionPopover(activeAnchor);
          }
        }
      }
      if (origQuotaResult) {
        return origQuotaResult.apply(this, arguments);
      }
    };
    wrappedQuota.__agPtQuotaWrapped = true;
    wrappedQuota.__agOrigQuota = origQuotaResult;
    window.__ag_on_official_quota_result = wrappedQuota;
  }

  function recordHistorySample(cid, stats) {
    if (!cid || !stats || !(stats.calls > 0)) return [];
    const list = Array.isArray(historyMap[cid]) ? historyMap[cid] : [];
    const last = list[list.length - 1];
    const tps = Number(stats.streamTps) || 0;
    const cache = Number(stats.turnCachePct) || 0;
    if (!last || last.calls !== stats.calls) {
      if (tps > 0 || cache > 0) {
        list.push({ calls: stats.calls, tps, cache });
        if (list.length > MAX_HISTORY) list.splice(0, list.length - MAX_HISTORY);
        historyMap[cid] = list;
        saveHistoryMap(historyMap);
      }
    } else if (tps > 0) {
      last.tps = tps;
      last.cache = cache;
      saveHistoryMap(historyMap);
    }
    return list;
  }

  function parseMetricsPayload(payload) {
    if (!payload || !payload.hasData) return null;
    const cid = String(payload.cascadeId || '').toLowerCase();
    const q = payload.quotaUsageTotals || {};
    const html = String(payload.tooltipHtml || '');
    const wrap = document.createElement('div');
    wrap.innerHTML = html;
    const text = (el) => (el ? (el.textContent || '').trim() : '');

    // Context header: "37% used · 192k / 512k"
    const ctxMeta = text(wrap.querySelector('.ag-tt-hdr .ag-tt-hdr-meta'));
    const ctxMatch = ctxMeta.match(/([0-9.]+)%\s*used\s*[·|]\s*([0-9.kKmM]+)\s*\/\s*([0-9.kKmM]+)/i);
    const ctxPct = ctxMatch ? parseFloat(ctxMatch[1]) : 0;
    const ctxUsedStr = ctxMatch ? ctxMatch[2] : '0';
    const ctxLimitStr = ctxMatch ? ctxMatch[3] : '0';
    const ctxLimitNum = parseTokValue(ctxLimitStr) || 1;

    // Stacked context segments
    const instrSegEl = wrap.querySelector('.ag-tt-ctx-seg-instr');
    const convSegEl = wrap.querySelector('.ag-tt-ctx-seg-conv');
    const instrPct = instrSegEl ? parseFloat(instrSegEl.style.width) || 0 : 0;
    const convPct = convSegEl ? parseFloat(convSegEl.style.width) || 0 : 0;
    const freePct = Math.max(0, 100 - instrPct - convPct);

    let instrTokStr = '0';
    let convTokStr = '0';
    let freeTokStr = '0';
    wrap.querySelectorAll('.ag-tt-ctx-legend .ag-tt-leg-item').forEach((item) => {
      const t = text(item);
      const b = text(item.querySelector('b'));
      if (/Instructions/i.test(t)) instrTokStr = b || '0';
      else if (/Conversation/i.test(t)) convTokStr = b || '0';
      else if (/Free/i.test(t)) freeTokStr = b || '0';
    });

    // Turn header: "Turn #23 · 2 steps · 23 turns"
    const secMeta = text(wrap.querySelector('.ag-tt-hdr.ag-tt-sec .ag-tt-hdr-meta'));
    const turnMatch = secMeta.match(/(?:Turn|Wake)\s*#(\d+)/i);
    const stepsMatch = secMeta.match(/(\d+)\s*step/i);
    const turnsMatch = secMeta.match(/(\d+)\s*(?:turn|wake)/i);
    const turnNum = turnMatch ? Number(turnMatch[1]) : 0;
    const turnSteps = stepsMatch ? Number(stepsMatch[1]) : 0;
    const totalTurns = turnsMatch ? Number(turnsMatch[1]) : turnNum;

    // Rows
    let turnNewStr = '';
    let turnCachePct = 0;
    let avgCachePct = 0;
    let streamTps = 0;
    let e2eTps = 0;
    let ttftStr = '';
    let streamDurStr = '';
    let totalDurStr = '';
    let thinkPct = 0;
    let respPct = 0;
    let outputMergedStr = '';

    wrap.querySelectorAll('.ag-tt-row').forEach((row) => {
      const lbl = text(row.querySelector('.ag-tt-lbl'));
      const full = text(row);
      if (/Prompt Cache/i.test(lbl)) {
        const tagText = text(row.querySelector('.ag-tt-cache-tag'));
        const nm = full.match(/\+\s*([0-9.kKmM]+)/);
        const tm = tagText.match(/([0-9.]+)%/) || full.match(/Turn\s*([0-9.]+)%/i);
        const am = full.match(/Avg\s*([0-9.]+)%/i);
        if (nm) turnNewStr = '+' + nm[1];
        if (tm) turnCachePct = parseFloat(tm[1]);
        if (am) avgCachePct = parseFloat(am[1]);
      } else if (/Throughput/i.test(lbl)) {
        const sm = full.match(/Stream\s*([0-9.]+)\s*tok\/s/i);
        const em = full.match(/E2E\s*([0-9.]+)\s*tok\/s/i);
        if (sm) streamTps = parseFloat(sm[1]);
        if (em) e2eTps = parseFloat(em[1]);
      } else if (/Latency/i.test(lbl)) {
        const tm = full.match(/(?:TTFT|Wait)\s*([0-9.]+s)/i);
        const sm = full.match(/(?:Stream|Flush)\s*([0-9.]+s)/i);
        const totm = full.match(/Total\s*([0-9.]+s)/i);
        if (tm) ttftStr = tm[1];
        if (sm) streamDurStr = sm[1];
        if (totm) totalDurStr = totm[1];
      } else if (/Output Split/i.test(lbl)) {
        const thm = full.match(/Think\s*([0-9.]+)%/i);
        const rm = full.match(/Resp\s*([0-9.]+)%/i);
        if (thm) thinkPct = parseFloat(thm[1]);
        if (rm) respPct = parseFloat(rm[1]);
      } else if (/^Output$/i.test(lbl)) {
        outputMergedStr = text(row.querySelector('.ag-tt-val'));
      }
    });

    // Fallback inline speed if not in tooltip
    if (!(streamTps > 0)) {
      const im = String(payload.inlineHtml || '').match(/([0-9.]+)\s*tok\/s/i);
      if (im) streamTps = parseFloat(im[1]);
    }

    const inTok = Number(q.inTok) || 0;
    const cacheTok = Number(q.cacheTok) || 0;
    const billedOut = Number(q.billedOut) || 0;
    const calls = Number(q.calls) || 0;

    return {
      cid,
      ctxPct,
      ctxUsedStr,
      ctxLimitStr,
      ctxLimitNum,
      instrPct,
      convPct,
      freePct,
      instrTokStr,
      convTokStr,
      freeTokStr,
      turnNum,
      turnSteps,
      totalTurns,
      calls,
      inTok,
      cacheTok,
      billedOut,
      totalTok: inTok + cacheTok + billedOut,
      turnNewStr,
      turnCachePct,
      avgCachePct,
      streamTps,
      e2eTps,
      ttftStr,
      streamDurStr,
      totalDurStr,
      thinkPct,
      respPct,
      outputMergedStr
    };
  }

  function ctxTier(pct) {
    if (pct >= 80) return 'crit';
    if (pct >= 60) return 'warn';
    return 'ok';
  }

  function cacheTier(pct) {
    if (pct >= 95) return 'good';
    if (pct >= 85) return 'fair';
    return 'low';
  }

  function buildRingSvg(pct, tier) {
    const r = 5.6;
    const c = 2 * Math.PI * r;
    const clamped = Math.max(0, Math.min(100, pct));
    const dash = ((clamped / 100) * c).toFixed(2);
    return (
      `<svg class="ag-pt-ico-ring ag-pt-tier-${tier}" width="13" height="13" viewBox="0 0 16 16" aria-hidden="true">` +
      `<circle class="ag-pt-ring-track" cx="8" cy="8" r="${r}" fill="none" stroke-width="2"/>` +
      `<circle class="ag-pt-ring-fill" cx="8" cy="8" r="${r}" fill="none" stroke-width="2" stroke-linecap="round" ` +
      `stroke-dasharray="${dash} ${c.toFixed(2)}" transform="rotate(-90 8 8)"/>` +
      `</svg>`
    );
  }

  const SPEED_ICON_SVG =
    '<svg class="ag-pt-ico-gauge" width="13" height="13" viewBox="0 0 16 16" fill="none" aria-hidden="true">' +
    '<circle cx="8" cy="8" r="6" stroke="currentColor" stroke-width="1.5" opacity="0.88"/>' +
    '<path d="M8 8L11.2 5.4" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>' +
    '<circle cx="8" cy="8" r="1.1" fill="currentColor"/>' +
    '</svg>';

  function buildSparklineSvg(samples) {
    const W = 224;
    const H = 56;
    const padX = 6;
    const padY = 8;
    const innerW = W - padX * 2;
    const innerH = H - padY * 2;
    const list = samples && samples.length > 0 ? samples : [];
    if (list.length === 0) return '';

    const tpsVals = list.map((s) => s.tps || 0);
    const maxTps = Math.max(50, ...tpsVals) * 1.15;
    const avgTps = tpsVals.reduce((a, b) => a + b, 0) / tpsVals.length;
    const avgY = padY + innerH - (avgTps / maxTps) * innerH;

    const ptX = (i) => (list.length === 1 ? padX + innerW / 2 : padX + (i / (list.length - 1)) * innerW);
    const tpsY = (v) => padY + innerH - Math.max(0, Math.min(1, v / maxTps)) * innerH;
    const cacheY = (v) => padY + innerH - Math.max(0, Math.min(1, v / 100)) * innerH;

    const tpsPts = list.map((s, i) => `${ptX(i).toFixed(1)},${tpsY(s.tps || 0).toFixed(1)}`);
    const cachePts = list.map((s, i) => `${ptX(i).toFixed(1)},${cacheY(s.cache || 0).toFixed(1)}`);
    const lastIdx = list.length - 1;
    const lastX = ptX(lastIdx).toFixed(1);
    const lastTpsY = tpsY(list[lastIdx].tps || 0).toFixed(1);
    const lastCacheY = cacheY(list[lastIdx].cache || 0).toFixed(1);

    const lines =
      list.length > 1
        ? `<polyline points="${cachePts.join(' ')}" fill="none" stroke="#6BB88A" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" opacity="0.9"/>` +
          `<polyline points="${tpsPts.join(' ')}" fill="none" stroke="#5B9BD5" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/>`
        : '';

    return (
      `<svg class="ag-pt-spark-svg" width="100%" height="${H}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">` +
      `<line x1="${padX}" y1="${avgY.toFixed(1)}" x2="${W - padX}" y2="${avgY.toFixed(1)}" stroke="currentColor" stroke-opacity="0.16" stroke-dasharray="3 3" stroke-width="1"/>` +
      lines +
      `<circle cx="${lastX}" cy="${lastCacheY}" r="2.3" fill="#6BB88A"/>` +
      `<circle cx="${lastX}" cy="${lastTpsY}" r="2.6" fill="#5B9BD5"/>` +
      `</svg>`
    );
  }

  function renderContextCardHtml(d) {
    const tier = ctxTier(d.ctxPct);
    const cTier = cacheTier(d.turnCachePct);
    const newCachePct = Math.max(0, 100 - d.turnCachePct);
    return (
      `<div class="ag-pt-card-hdr">` +
      `<span class="ag-pt-card-title">Context Window</span>` +
      `<span class="ag-pt-card-meta ag-pt-tier-${tier}">${d.ctxPct.toFixed(d.ctxPct >= 10 ? 0 : 1)}% used · ${esc(d.ctxUsedStr)} / ${esc(d.ctxLimitStr)}</span>` +
      `</div>` +
      `<div class="ag-pt-stack-bar">` +
      `<span class="ag-pt-seg-instr" style="width:${Math.max(0, d.instrPct).toFixed(1)}%"></span>` +
      `<span class="ag-pt-seg-conv" style="width:${Math.max(0, d.convPct).toFixed(1)}%"></span>` +
      `</div>` +
      `<div class="ag-pt-list">` +
      `<div class="ag-pt-row"><span class="ag-pt-lbl"><i class="ag-pt-dot ag-pt-dot-instr"></i>Instructions &amp; tools</span><span class="ag-pt-val-group"><span class="ag-pt-num">${esc(d.instrTokStr)}</span><span class="ag-pt-pct">${d.instrPct.toFixed(1)}%</span></span></div>` +
      `<div class="ag-pt-row"><span class="ag-pt-lbl"><i class="ag-pt-dot ag-pt-dot-conv"></i>Conversation</span><span class="ag-pt-val-group"><span class="ag-pt-num">${esc(d.convTokStr)}</span><span class="ag-pt-pct">${d.convPct.toFixed(1)}%</span></span></div>` +
      `<div class="ag-pt-row"><span class="ag-pt-lbl"><i class="ag-pt-dot ag-pt-dot-free"></i>Free space</span><span class="ag-pt-val-group"><span class="ag-pt-num">${esc(d.freeTokStr)}</span><span class="ag-pt-pct">${d.freePct.toFixed(1)}%</span></span></div>` +
      `</div>` +
      `<div class="ag-pt-divider"></div>` +
      `<div class="ag-pt-sub-hdr"><span>Turn Prompt Cache</span><span class="ag-pt-badge ag-pt-badge-${cTier}">${d.turnCachePct.toFixed(1)}% hit</span></div>` +
      `<div class="ag-pt-stack-bar ag-pt-stack-thin">` +
      `<span class="ag-pt-seg-cache" style="width:${Math.max(0, d.turnCachePct).toFixed(1)}%"></span>` +
      `<span class="ag-pt-seg-new" style="width:${newCachePct.toFixed(1)}%"></span>` +
      `</div>` +
      `<div class="ag-pt-list">` +
      `<div class="ag-pt-row"><span class="ag-pt-lbl"><i class="ag-pt-dot ag-pt-dot-cache"></i>Cache reused</span><span class="ag-pt-val-group"><span class="ag-pt-pct">${d.turnCachePct.toFixed(1)}%</span></span></div>` +
      `<div class="ag-pt-row"><span class="ag-pt-lbl"><i class="ag-pt-dot ag-pt-dot-new"></i>Turn new input</span><span class="ag-pt-val-group"><span class="ag-pt-num">${esc(d.turnNewStr || '-')}</span></span></div>` +
      `</div>` +
      `<div class="ag-pt-foot"><span>Session avg cache</span><span class="ag-pt-num ag-pt-badge-txt-${cacheTier(d.avgCachePct)}">${d.avgCachePct.toFixed(1)}%</span></div>`
    );
  }

  function renderStatsCardHtml(d, samples) {
    const tpsVals = samples.map((s) => s.tps).filter((v) => v > 0);
    const avgTps = tpsVals.length > 0 ? tpsVals.reduce((a, b) => a + b, 0) / tpsVals.length : d.streamTps;
    const peakTps = tpsVals.length > 0 ? Math.max(...tpsVals) : d.streamTps;
    const sampleLbl = samples.length > 1 ? `Last ${samples.length} calls` : 'Live sample';

    const splitHtml = d.outputMergedStr
      ? `<div class="ag-pt-row"><span class="ag-pt-lbl">Output</span><span class="ag-pt-num">${esc(d.outputMergedStr)}</span></div>`
      : `<div class="ag-pt-split-wrap">` +
        `<div class="ag-pt-sub-hdr"><span>Output Split</span><span class="ag-pt-split-lbls"><b class="ag-pt-c-think">Think ${d.thinkPct}%</b> · <b class="ag-pt-c-resp">Resp ${d.respPct}%</b></span></div>` +
        `<div class="ag-pt-stack-bar ag-pt-stack-thin">` +
        `<span class="ag-pt-seg-think" style="width:${d.thinkPct}%"></span>` +
        `<span class="ag-pt-seg-resp" style="width:${d.respPct}%"></span>` +
        `</div>` +
        `</div>`;

    return (
      `<div class="ag-pt-card-hdr">` +
      `<span class="ag-pt-card-title">Session Stats</span>` +
      `<span class="ag-pt-card-meta">Turn #${d.turnNum} · ${d.turnSteps} ${d.turnSteps === 1 ? 'step' : 'steps'}</span>` +
      `</div>` +
      `<div class="ag-pt-list">` +
      `<div class="ag-pt-row"><span class="ag-pt-lbl">Turns / Calls</span><span class="ag-pt-num">${d.totalTurns} / ${d.calls}</span></div>` +
      `<div class="ag-pt-row ag-pt-row-em"><span class="ag-pt-lbl">Total Tokens</span><span class="ag-pt-num">${fmtTok(d.totalTok)}</span></div>` +
      `<div class="ag-pt-row ag-pt-row-sub"><span class="ag-pt-lbl">New Input</span><span class="ag-pt-num">${fmtTok(d.inTok)}</span></div>` +
      `<div class="ag-pt-row ag-pt-row-sub"><span class="ag-pt-lbl">Cache Read</span><span class="ag-pt-num">${fmtTok(d.cacheTok)}</span></div>` +
      `<div class="ag-pt-row ag-pt-row-sub"><span class="ag-pt-lbl">Output</span><span class="ag-pt-num">${fmtTok(d.billedOut)}</span></div>` +
      `</div>` +
      `<div class="ag-pt-divider"></div>` +
      `<div class="ag-pt-list">` +
      `<div class="ag-pt-row"><span class="ag-pt-lbl">Latest Speed</span><span class="ag-pt-num ag-pt-c-blue">${d.streamTps.toFixed(1)} tok/s</span></div>` +
      (tpsVals.length > 1
        ? `<div class="ag-pt-row"><span class="ag-pt-lbl">Avg / Peak</span><span class="ag-pt-num">${avgTps.toFixed(1)} / ${peakTps.toFixed(1)}</span></div>`
        : '') +
      `</div>` +
      `<div class="ag-pt-spark-box">` +
      `<div class="ag-pt-spark-hdr"><span>Throughput &amp; Cache</span><span>${sampleLbl}</span></div>` +
      buildSparklineSvg(samples) +
      `<div class="ag-pt-spark-leg">` +
      `<span><i class="ag-pt-dot ag-pt-dot-conv"></i>tok/s</span>` +
      `<span><i class="ag-pt-dot ag-pt-dot-cache"></i>cache %</span>` +
      `<span class="ag-pt-spark-e2e">E2E ${d.e2eTps.toFixed(1)}</span>` +
      `</div>` +
      `</div>` +
      splitHtml +
      renderQuotaSectionHtml() +
      `<div class="ag-pt-foot ag-pt-foot-3">` +
      `<span>TTFT <b>${esc(d.ttftStr || '-')}</b></span>` +
      `<span>Stream <b>${esc(d.streamDurStr || '-')}</b></span>` +
      `<span>Total <b>${esc(d.totalDurStr || '-')}</b></span>` +
      `</div>`
    );
  }

  // Popover state
  let popoverEl = document.getElementById(POPOVER_ID);
  if (!popoverEl) {
    popoverEl = document.createElement('div');
    popoverEl.id = POPOVER_ID;
    popoverEl.className = 'ag-pt-popover';
    document.body.appendChild(popoverEl);
  }

  let activeAnchor = null;
  let activeKind = null;
  let pinnedAnchor = null;
  let hideTimer = null;

  function clearHideTimer() {
    if (hideTimer) {
      clearTimeout(hideTimer);
      hideTimer = null;
    }
  }

  function hidePopover(force = false) {
    clearHideTimer();
    if (!force && pinnedAnchor) return;
    pinnedAnchor = null;
    activeAnchor = null;
    activeKind = null;
    popoverEl.classList.remove('ag-pt-open');
    document.querySelectorAll('.ag-pt-chip.ag-pt-chip-active').forEach((el) => {
      el.classList.remove('ag-pt-chip-active');
    });
  }

  function scheduleHide() {
    if (pinnedAnchor) return;
    clearHideTimer();
    hideTimer = setTimeout(() => hidePopover(false), 150);
  }

  function positionPopover(anchor) {
    if (!anchor || !anchor.isConnected) return;
    const rect = anchor.getBoundingClientRect();
    const popW = popoverEl.offsetWidth || 268;
    const popH = popoverEl.offsetHeight || 220;
    const vw = window.innerWidth;
    let left = rect.right - popW;
    if (left < 10) left = 10;
    if (left + popW > vw - 10) left = vw - popW - 10;
    let top = rect.top - popH - 10;
    if (top < 10) top = rect.bottom + 10;
    popoverEl.style.left = `${Math.round(left)}px`;
    popoverEl.style.top = `${Math.round(top)}px`;
  }

  const chipDataMap = new WeakMap();

  function renderPopoverContent(kind, data) {
    if (!data) return;
    const samples = recordHistorySample(data.cid, data);
    popoverEl.dataset.agPtKind = kind;
    popoverEl.innerHTML = kind === 'ctx' ? renderContextCardHtml(data) : renderStatsCardHtml(data, samples);
  }

  function showPopoverForChip(chip, kind, pin = false) {
    const data = chipDataMap.get(chip);
    if (!data) return;
    clearHideTimer();
    if (pin) {
      if (pinnedAnchor === chip) {
        hidePopover(true);
        return;
      }
      pinnedAnchor = chip;
    }
    activeAnchor = chip;
    activeKind = kind;
    document.querySelectorAll('.ag-pt-chip.ag-pt-chip-active').forEach((el) => {
      if (el !== chip) el.classList.remove('ag-pt-chip-active');
    });
    chip.classList.add('ag-pt-chip-active');
    renderPopoverContent(kind, data);
    popoverEl.classList.add('ag-pt-open');
    requestAnimationFrame(() => positionPopover(chip));
    if (kind === 'stats' && !quotaState.loading) {
      triggerQuotaQuery(false);
    }
  }

  function onPopoverClick(ev) {
    const btn = ev.target && ev.target.closest && ev.target.closest('[data-ag-pt-quota-refresh]');
    if (!btn) return;
    ev.preventDefault();
    ev.stopPropagation();
    triggerQuotaQuery(true);
  }
  popoverEl.addEventListener('click', onPopoverClick);

  function onPopoverEnter() {
    clearHideTimer();
  }
  function onPopoverLeave() {
    scheduleHide();
  }
  function onDocClick(ev) {
    if (!pinnedAnchor) return;
    if (popoverEl.contains(ev.target)) return;
    if (ev.target && ev.target.closest && ev.target.closest('.ag-pt-chip')) return;
    hidePopover(true);
  }

  popoverEl.addEventListener('mouseenter', onPopoverEnter);
  popoverEl.addEventListener('mouseleave', onPopoverLeave);
  document.addEventListener('click', onDocClick, true);

  function mountChipsInPill(pill, payload) {
    if (!pill || !pill.isConnected) return;
    const data = parseMetricsPayload(payload);
    if (!data) {
      const existing = pill.querySelector('.ag-pt-pills');
      if (existing) existing.remove();
      pill.classList.remove('ag-pt-enhanced');
      return;
    }

    const samples = recordHistorySample(data.cid, data);
    pill.classList.add('ag-pt-enhanced');

    let wrap = pill.querySelector('.ag-pt-pills');
    if (!wrap) {
      wrap = document.createElement('span');
      wrap.className = 'ag-pt-pills';
      wrap.innerHTML =
        `<button type="button" class="ag-pt-chip" data-ag-pt-kind="ctx" aria-label="Context Window"></button>` +
        `<button type="button" class="ag-pt-chip" data-ag-pt-kind="stats" aria-label="Session Stats"></button>`;
      wrap.querySelectorAll('.ag-pt-chip').forEach((btn) => {
        const kind = btn.getAttribute('data-ag-pt-kind');
        btn.addEventListener('mouseenter', () => showPopoverForChip(btn, kind, false));
        btn.addEventListener('mouseleave', scheduleHide);
        btn.addEventListener('click', (ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          showPopoverForChip(btn, kind, true);
        });
      });
      pill.appendChild(wrap);
    }

    const ctxBtn = wrap.querySelector('[data-ag-pt-kind="ctx"]');
    const statsBtn = wrap.querySelector('[data-ag-pt-kind="stats"]');
    const tier = ctxTier(data.ctxPct);

    if (ctxBtn) {
      ctxBtn.innerHTML = `${buildRingSvg(data.ctxPct, tier)}<span class="ag-pt-chip-val ag-pt-tier-${tier}">${Math.round(data.ctxPct)}%</span>`;
      chipDataMap.set(ctxBtn, data);
    }
    if (statsBtn) {
      const speedVal = data.streamTps > 0 ? Math.round(data.streamTps) : 0;
      statsBtn.innerHTML = `${SPEED_ICON_SVG}<span class="ag-pt-chip-val">${speedVal} tok/s</span>`;
      chipDataMap.set(statsBtn, data);
    }

    // Live-refresh popover if currently open for this pill
    if (activeAnchor && (activeAnchor === ctxBtn || activeAnchor === statsBtn) && popoverEl.classList.contains('ag-pt-open')) {
      renderPopoverContent(activeKind, data);
      positionPopover(activeAnchor);
    }
    void samples;
  }

  function syncAllPills() {
    document.querySelectorAll('#ag-live-metrics-pill, .ag-live-metrics-pill').forEach((pill) => {
      const cid = String(pill.getAttribute('data-ag-cascade-id') || '').toLowerCase();
      const map = window.__ag_metrics_by_id;
      const p = (cid && map && map[cid]) || window.__ag_last_metrics || null;
      if (p && p.hasData) {
        mountChipsInPill(pill, p);
      }
    });
  }

  const origRenderMetrics = typeof window.__ag_render_metrics === 'function' ? window.__ag_render_metrics : null;
  if (origRenderMetrics && !origRenderMetrics.__agPtWrapped) {
    const baseFn = origRenderMetrics.__agOrig || origRenderMetrics;
    const wrapped = function (payload) {
      const res = baseFn.apply(this, arguments);
      try {
        if (payload && payload.hasData) {
          const cid = String(payload.cascadeId || '').toLowerCase();
          document.querySelectorAll('#ag-live-metrics-pill, .ag-live-metrics-pill').forEach((pill) => {
            const pcid = String(pill.getAttribute('data-ag-cascade-id') || '').toLowerCase();
            if (!pcid || !cid || pcid === cid) {
              mountChipsInPill(pill, payload);
            }
          });
        }
      } catch {}
      return res;
    };
    wrapped.__agPtWrapped = true;
    wrapped.__agOrig = baseFn;
    window.__ag_render_metrics = wrapped;
  }

  // Initial sync + lightweight periodic safety check for SPA route switches
  syncAllPills();
  const routeCheckTimer = setInterval(() => {
    translateSidebarTokenLabel();
    syncAllPills();
  }, 1500);

  ctx.onCleanup(() => {
    clearInterval(routeCheckTimer);
    clearHideTimer();
    document.removeEventListener('click', onDocClick, true);
    if (popoverEl) {
      popoverEl.removeEventListener('mouseenter', onPopoverEnter);
      popoverEl.removeEventListener('mouseleave', onPopoverLeave);
      popoverEl.removeEventListener('click', onPopoverClick);
      popoverEl.remove();
    }
    if (window.__ag_on_official_quota_result && window.__ag_on_official_quota_result.__agPtQuotaWrapped) {
      window.__ag_on_official_quota_result = window.__ag_on_official_quota_result.__agOrigQuota || null;
    }
    document.querySelectorAll('.ag-pt-pills').forEach((el) => el.remove());
    document.querySelectorAll('.ag-pt-enhanced').forEach((el) => el.classList.remove('ag-pt-enhanced'));
    const baseStyle = document.getElementById('ag-custom-fonts');
    if (baseStyle) {
      delete baseStyle.dataset.agUserStripped;
    }
    if (window.__ag_render_metrics && window.__ag_render_metrics.__agOrig) {
      window.__ag_render_metrics = window.__ag_render_metrics.__agOrig;
    }
  });
})(ctx);

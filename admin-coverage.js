(function (global) {
  'use strict';

  const fields = {
    governorate: {label: 'اسم المحافظة', action: 'إضافة محافظة'},
    area: {label: 'اسم المنطقة', action: 'إضافة منطقة'}
  };
  const writeRejections = new Set(['23505', '23503', '42501', 'P0001']);
  let state;

  function sameSession(screen) {
    return screen && ME && screen.owner === ME && screen.data === D && ACC.role === 'full' && !authGate.blocked;
  }

  function visible(screen) {
    return sameSession(screen) && tab === 'coverage' && screen.page?.isConnected;
  }

  function editing() {
    return Boolean(visible(state) && (state.pending || [...state.drafts.values()].some(draft => draft.value)));
  }

  function entryForm(kind) {
    const {label, action} = fields[kind];
    return `<form class="frm" id="coverage-${kind}-form" novalidate>
      <div class="f">
        <label for="coverage-${kind}-name">${label}</label>
        <input id="coverage-${kind}-name" type="text" dir="auto" maxlength="80" autocomplete="off" required aria-describedby="coverage-${kind}-error">
        <div id="coverage-${kind}-error" class="aw-error" role="alert"></div>
      </div>
      <button type="submit" class="b" id="coverage-${kind}-add">
        <span aria-hidden="true">${ic('plus')}</span><span>${action}</span>
      </button>
    </form>`;
  }

  function syncControls(screen) {
    if (!visible(screen)) return;
    const coverage = D.deliveryCoverage;
    const readOnly = offline.denied();
    $('coverage-governorate').disabled = Boolean(screen.pending) || !coverage?.governorates.length;
    for (const [kind, {action}] of Object.entries(fields)) {
      const field = $(`coverage-${kind}-name`);
      const button = $(`coverage-${kind}-add`);
      const blocked = readOnly || Boolean(screen.pending) || (kind === 'area' && !screen.governorate);
      field.disabled = blocked;
      button.disabled = blocked;
      button.lastElementChild.textContent = screen.pending === kind ? 'جارٍ الحفظ…' : action;
      button.classList.toggle('load', screen.pending === kind);
      const error = screen.drafts.get(kind === 'area' ? screen.governorate : null)?.error;
      field.setAttribute('aria-invalid', String(Boolean(error?.invalid)));
      const feedback = $(`coverage-${kind}-error`);
      if (feedback.textContent !== (error?.message || '')) feedback.textContent = error?.message || '';
    }
    const failed = !coverage || D.deliveryCoverageError || screen.failedCoverage === coverage;
    screen.page.querySelectorAll('[data-coverage-route]').forEach(button => {
      button.disabled = readOnly || Boolean(screen.pending) || failed;
    });
    $('coverage-load-error').hidden = !failed;
    const loadMessage = failed ? (coverage
      ? 'تعذّر تحديث المحافظات والمناطق. تُعرض آخر قائمة متاحة.'
      : 'تعذّر تحميل المحافظات والمناطق.') : '';
    const loadFeedback = $('coverage-load-message');
    if (loadFeedback.textContent !== loadMessage) loadFeedback.textContent = loadMessage;
    $('coverage-retry').disabled = Boolean(screen.pending);
    $('coverage-retry').textContent = screen.pending === 'retry' ? 'جارٍ التحديث…' : 'إعادة المحاولة';
    const message = screen.notice || (readOnly ? offline.error().error.message : '');
    const status = $('coverage-status');
    if (status.textContent !== message) status.textContent = message;
  }

  function drawAreas(screen) {
    const coverage = D.deliveryCoverage;
    const governorate = screen.governorate;
    $('coverage-area-name').value = screen.drafts.get(governorate)?.value || '';
    $('coverage-areas-heading').textContent = governorate ? `المناطق في ${governorate}` : 'المناطق';
    const list = $('coverage-areas');
    if (!coverage) {
      list.innerHTML = '';
      return;
    }
    if (!governorate) {
      list.innerHTML = `<p class="mut">${coverage.governorates.length
        ? 'اختر محافظة لعرض مناطقها.' : 'أضف محافظة أولًا لإضافة مناطق إليها.'}</p>`;
      return;
    }
    const areas = coverage.areas.filter(area => area.governorate === governorate)
      .sort((a, b) => a.name.localeCompare(b.name, 'ar'));
    list.innerHTML = areas.length
      ? `<ul class="dsec" aria-label="المناطق المسجّلة" style="list-style:none">${areas.map(area => {
        const route = area.captain_override;
        const captain = D.captains.find(c => c.id === route?.captain_id);
        const routing = !route ? 'إسناد المحافظة' : route.available ? (captain?.name || 'كابتن المنطقة') : 'كابتن المنطقة غير متاح';
        const action = route ? 'تعديل الاستثناء' : 'إضافة استثناء';
        return `<li class="dr" style="flex-wrap:wrap;gap:8px">
          <div style="min-width:0;overflow-wrap:anywhere"><bdi>${esc(area.name)}</bdi><div class="mut">${esc(routing)}</div></div>
          <button type="button" class="b s o" data-coverage-route="${esc(area.name)}" aria-label="${action} لمنطقة ${esc(area.name)}">${action}</button>
        </li>`;
      }).join('')}</ul>`
      : '<p class="mut">لا توجد مناطق مسجّلة في هذه المحافظة بعد.</p>';
  }

  function render() {
    if (!ME || ACC.role !== 'full' || authGate.blocked || tab !== 'coverage') return;
    if (!sameSession(state)) {
      state = {owner: ME, data: D, governorate: '', drafts: new Map()};
    }
    const screen = state;
    if (!screen.page?.isConnected) {
      $('main').innerHTML = `<div id="coverage-page">
        <div class="pg"><h2>المحافظات والمناطق</h2></div>
        <section class="card" id="coverage-load-error" hidden>
          <p id="coverage-load-message" role="alert"></p>
          <button type="button" class="b o" id="coverage-retry">إعادة المحاولة</button>
        </section>
        <div id="coverage-status" class="mut" role="status"></div>
        <div class="row" style="align-items:flex-start">
          <section class="card" aria-labelledby="coverage-governorates-heading" style="flex:1 1 260px;min-width:0">
            <h3 id="coverage-governorates-heading" style="margin:0 0 12px">المحافظات</h3>
            <div class="frm"><div class="f">
              <label for="coverage-governorate">عرض مناطق المحافظة</label>
              <select id="coverage-governorate" aria-controls="coverage-areas"></select>
            </div></div>
            ${entryForm('governorate')}
          </section>
          <section class="card" aria-labelledby="coverage-areas-heading" style="flex:2 1 260px;min-width:0">
            <h3 id="coverage-areas-heading" style="margin:0 0 12px;overflow-wrap:anywhere">المناطق</h3>
            ${entryForm('area')}
            <div id="coverage-areas" aria-live="polite"></div>
          </section>
        </div>
      </div>`;
      screen.page = $('coverage-page');
      for (const kind of Object.keys(fields)) {
        const field = $(`coverage-${kind}-name`);
        field.oninput = () => {
          const parent = kind === 'area' ? screen.governorate : null;
          screen.drafts.set(parent, {value: field.value});
          screen.notice = '';
          syncControls(screen);
        };
        $(`coverage-${kind}-form`).onsubmit = event => {
          event.preventDefault();
          void save(screen, kind);
        };
      }
      $('coverage-governorate-name').value = screen.drafts.get(null)?.value || '';
      $('coverage-governorate').onchange = event => {
        screen.governorate = event.target.value;
        screen.notice = '';
        drawAreas(screen);
        syncControls(screen);
      };
      $('coverage-retry').onclick = () => retry(screen);
      $('coverage-areas').onclick = event => {
        const button = event.target.closest('[data-coverage-route]');
        if (button && !button.disabled) void setAreaCaptain(screen, button.dataset.coverageRoute);
      };
    }

    const governorates = [...(D.deliveryCoverage?.governorates || [])].sort((a, b) => a.localeCompare(b, 'ar'));
    if (!governorates.includes(screen.governorate)) screen.governorate = '';
    const select = $('coverage-governorate');
    select.innerHTML = `<option value="" disabled>${governorates.length ? 'اختر المحافظة' : 'لا توجد محافظات متاحة'}</option>` +
      governorates.map(name => `<option value="${esc(name)}">${esc(name)}</option>`).join('');
    select.value = screen.governorate;
    drawAreas(screen);
    syncControls(screen);
  }

  async function setAreaCaptain(screen, name) {
    if (!visible(screen) || screen.pending || offline.denied()) return;
    const governorate = screen.governorate;
    const area = D.deliveryCoverage?.areas.find(area => area.governorate === governorate && area.name === name);
    if (!area) return;
    const captains = D.captains.filter(captain => captain.active && captain.warehouse_id)
      .sort((a, b) => a.name.localeCompare(b.name, 'ar'))
      .map(captain => ({id: captain.id, label: captain.name, sub: wname(captain.warehouse_id)}));
    if (!captains.length && !area.captain_override) {
      toast('أضف كابتنًا فعّالًا مرتبطًا بمستودع أولًا.', 'err');
      return;
    }
    screen.pending = 'exception';
    syncControls(screen);
    try {
      const selected = await pickDlg(`إسناد طلبات منطقة ${esc(name)} الجديدة`, captains, {
        sel: [area.captain_override?.captain_id],
        none: area.captain_override ? 'العودة لإسناد المحافظة' : ''
      });
      if (!selected || !visible(screen) || offline.denied()) return;
      const captain = selected[0] || null;
      const request = sb.rpc('set_delivery_area_captain', {p_governorate: governorate, p_area: name, p_captain: captain});
      const message = captain ? 'تم حفظ استثناء إسناد المنطقة.' : 'تمت إعادة المنطقة إلى إسناد المحافظة.';
      const saved = await run(Promise.resolve(request).then(result => {
        if (!result.error && sameSession(screen)) {
          D.deliveryCoverage = {...D.deliveryCoverage, areas: D.deliveryCoverage.areas.map(entry => {
            if (entry.governorate !== governorate || entry.name !== name) return entry;
            const updated = {governorate, name};
            return result.data ? {...updated, captain_override: result.data} : updated;
          })};
        }
        return result;
      }), message);
      if (saved && sameSession(screen)) screen.notice = message;
    } finally {
      screen.pending = '';
      if (visible(screen)) {
        drawAreas(screen);
        syncControls(screen);
        [...screen.page.querySelectorAll('[data-coverage-route]')]
          .find(button => button.dataset.coverageRoute === name)?.focus({preventScroll: true});
      }
    }
  }

  function rememberLocation(kind, name, governorate) {
    const coverage = D.deliveryCoverage || {governorates: [], areas: []};
    if (kind === 'governorate' && !coverage.governorates.includes(name)) {
      D.deliveryCoverage = {...coverage, governorates: [...coverage.governorates, name]};
    }
    if (kind === 'area' && !coverage.areas.some(area => area.governorate === governorate && area.name === name)) {
      D.deliveryCoverage = {...coverage, areas: [...coverage.areas, {governorate, name}]};
    }
  }

  async function save(screen, kind) {
    if (!visible(screen) || screen.pending) return;
    if (offline.denied()) {
      syncControls(screen);
      return;
    }
    const field = $(`coverage-${kind}-name`);
    const selected = screen.governorate;
    const governorate = kind === 'area' ? selected : null;
    const selectNewGovernorate = kind === 'governorate' && !selected;
    const draft = {value: field.value};
    screen.drafts.set(governorate, draft);
    const name = draft.value.trim();
    if (!name || name.length > 80) {
      draft.error = {message: `أدخل ${fields[kind].label} بحيث لا يتجاوز 80 حرفًا.`, invalid: true};
      syncControls(screen);
      field.focus();
      return;
    }
    if (kind === 'area' && !D.deliveryCoverage?.governorates.includes(governorate)) {
      draft.error = {message: 'اختر محافظة موجودة لإضافة المنطقة إليها.'};
      syncControls(screen);
      $('coverage-governorate').focus();
      return;
    }

    const uncertain = 'تعذّر تأكيد الحفظ. تحقق من القائمة قبل إعادة المحاولة.';
    const wasFocused = document.activeElement?.closest(`#coverage-${kind}-form`);
    screen.pending = kind;
    screen.notice = 'جارٍ الحفظ…';
    syncControls(screen);
    let savedName;
    try {
      const result = await sb.rpc('add_delivery_location', {p_name: name, p_governorate: governorate});
      if (!sameSession(screen)) return;
      if (result.error || typeof result.data !== 'string' || !result.data) {
        const code = result.error?.code;
        const knownRejection = code === 'OFFLINE_READ_ONLY' ||
          (result.status !== 0 && !(result.status >= 500) && writeRejections.has(code));
        draft.error = {
          message: (knownRejection && result.error.message) || uncertain,
          invalid: knownRejection && code === '23505'
        };
        return;
      }
      savedName = result.data;
      rememberLocation(kind, savedName, governorate);
      screen.drafts.delete(governorate);
      if (selectNewGovernorate) screen.governorate = savedName;
      screen.notice = kind === 'area' ? `تمت إضافة منطقة ${savedName}.` : `تمت إضافة محافظة ${savedName}.`;
      if (visible(screen)) {
        $(`coverage-${kind}-name`).value = '';
        toast(screen.notice, 'ok');
        const refreshed = await refresh();
        if (sameSession(screen)) {
          rememberLocation(kind, savedName, governorate);
          if (selectNewGovernorate) screen.governorate = savedName;
          screen.failedCoverage = refreshed?.ok === false ? D.deliveryCoverage : null;
        }
      }
    } catch {
      if (sameSession(screen)) {
        if (savedName) screen.failedCoverage = D.deliveryCoverage;
        else draft.error = {message: uncertain};
      }
    } finally {
      screen.pending = '';
      if (!savedName) screen.notice = '';
      if (visible(screen)) {
        render();
        const target = draft.error ? field : $(`coverage-${kind}-add`);
        if (wasFocused && document.activeElement === document.body && target.isConnected && !target.disabled) {
          target.focus({preventScroll: true});
        }
      }
    }
  }

  async function retry(screen) {
    if (!visible(screen) || screen.pending) return;
    if (navigator.onLine === false) {
      screen.notice = '';
      syncControls(screen);
      return;
    }
    const retryHadFocus = document.activeElement === $('coverage-retry');
    screen.pending = 'retry';
    screen.notice = 'جارٍ التحديث…';
    syncControls(screen);
    try {
      const result = offline.readonly ? await offline.retry() : await refresh();
      if (sameSession(screen)) screen.failedCoverage = result?.ok === false ? D.deliveryCoverage : null;
    } catch {
      if (sameSession(screen)) screen.failedCoverage = D.deliveryCoverage;
    } finally {
      screen.pending = '';
      screen.notice = '';
      if (visible(screen)) {
        render();
        const retryButton = $('coverage-retry');
        if (retryHadFocus && [document.body, retryButton].includes(document.activeElement)) {
          const target = !$('coverage-load-error').hidden ? retryButton : $('coverage-governorate');
          (target.disabled ? $('coverage-governorate-name') : target).focus({preventScroll: true});
        }
      }
    }
  }

  global.addEventListener('offline', () => syncControls(state));
  global.addEventListener('online', () => syncControls(state));
  global.AdminDeliveryCoverage = {render, editing};
})(globalThis);

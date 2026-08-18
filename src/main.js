import './style.css';

const STORAGE_KEYS = { openai: 'issue-report.openai-api-key', gemini: 'issue-report.gemini-api-key' };
const sourceOptions = [['public', '정부·공공기관'], ['research', '연구·학술'], ['news', '뉴스'], ['business', '기업'], ['global', '국제기구']];
const state = { query: '', reportType: 'one-page', period: '30d', sources: ['public', 'research', 'news'], hasGenerated: false, apiStatus: 'idle', apiError: '', apiKeys: { openai: readSessionKey('openai'), gemini: readSessionKey('gemini') } };
const app = document.querySelector('#app');

function readSessionKey(provider) { try { return sessionStorage.getItem(STORAGE_KEYS[provider]) || ''; } catch { return ''; } }
function saveSessionKeys() { try { Object.entries(state.apiKeys).forEach(([provider, key]) => key.trim() ? sessionStorage.setItem(STORAGE_KEYS[provider], key.trim()) : sessionStorage.removeItem(STORAGE_KEYS[provider])); state.apiStatus = 'saved'; state.apiError = ''; } catch { state.apiStatus = 'error'; state.apiError = '이 브라우저에서는 세션 저장을 사용할 수 없습니다.'; } }
function clearSessionKeys() { try { Object.values(STORAGE_KEYS).forEach((key) => sessionStorage.removeItem(key)); } catch { /* storage unavailable */ } state.apiKeys = { openai: '', gemini: '' }; state.apiStatus = 'cleared'; state.apiError = ''; state.hasGenerated = false; }
function missingProviders() { return Object.entries(state.apiKeys).filter(([, key]) => !key.trim()).map(([provider]) => provider === 'openai' ? 'OpenAI' : 'Gemini'); }

function generateDraft({ query, reportType, period, sources }) {
  const subject = query.trim() || '입력한 이슈';
  const sourceLabels = sources.map((key) => sourceOptions.find(([id]) => id === key)?.[1]).join(', ');
  const periodLabel = { '7d': '최근 7일', '30d': '최근 30일', '1y': '최근 1년', all: '전체 기간' }[period];
  const meta = `<div class="draft-meta"><span>${reportType === 'situation' ? '현황-문제점-대응방향' : '보고용 1장 페이퍼'}</span><span>${periodLabel} · ${sourceLabels || '선택한 소스 없음'}</span></div>`;
  if (reportType === 'situation') return `${meta}<h3>${subject} 대응 현황</h3><section><h4>현황</h4><p>${subject} 관련 동향과 이해관계자 반응을 중심으로 자료를 수집하고 있습니다. 최근 공개 자료를 기준으로 핵심 변화를 모니터링할 필요가 있습니다.</p></section><section><h4>문제점</h4><p>정보가 여러 채널에 분산되어 있어 사실관계와 영향 범위를 빠르게 비교하기 어렵습니다. 대응 메시지와 후속 조치의 우선순위 정리가 필요합니다.</p></section><section><h4>대응방향</h4><ol><li>공식 자료와 주요 보도를 교차 확인해 핵심 사실을 확정합니다.</li><li>단기 영향과 중장기 리스크를 구분해 대응 우선순위를 설정합니다.</li><li>대외 커뮤니케이션 메시지와 실행 담당·일정을 정리합니다.</li></ol></section>`;
  return `${meta}<h3>${subject} 이슈 대응 보고</h3><section><h4>핵심 요약</h4><p>${subject} 관련 주요 동향이 확인되어 현황과 파급효과를 정리했습니다. 추가 사실 확인과 부서 간 공조를 통해 선제적인 대응이 필요한 상황입니다.</p></section><section><h4>주요 현황</h4><ul><li>관련 공개 정보 및 이해관계자 동향을 지속 모니터링</li><li>조직·사업에 미치는 단기 영향과 잠재 리스크 검토</li><li>유관 부서 및 외부 기관의 대응 사례 비교</li></ul></section><section><h4>제안 및 요청사항</h4><p>핵심 사실관계를 확정한 뒤 대응 원칙과 커뮤니케이션 메시지를 마련하고, 다음 보고 시점까지 실행 현황을 업데이트합니다.</p></section>`;
}

function keyField(provider, label, hint) { const value = state.apiKeys[provider].replaceAll('&', '&amp;').replaceAll('"', '&quot;'); return `<div class="key-field"><label class="field-label" for="${provider}-key">${label} API 키 <span>*</span></label><div class="key-input-wrap"><input id="${provider}-key" name="${provider}Key" type="password" autocomplete="off" value="${value}" placeholder="${hint}" /><span class="key-lock">●●●</span></div></div>`; }

function render() {
  const statusText = { idle: '아직 저장하지 않음', saved: '세션에 저장됨', unsaved: '변경사항 있음', cleared: '세션이 비워짐', error: '저장할 수 없음' }[state.apiStatus];
  const missing = missingProviders();
  app.innerHTML = `<header class="topbar"><div class="brand"><span class="brand-mark">IR</span><div><strong>이슈 대응·성과 보고서</strong><small>초안 생성기</small></div></div><div class="status"><span class="status-dot"></span>초안 모드</div></header>
    <main class="page-shell"><div class="intro"><div><p class="eyebrow">ISSUE RESPONSE DESK</p><h1>이슈를 입력하면<br /><em>보고서의 뼈대</em>가 완성됩니다.</h1><p class="lede">키워드나 뉴스 본문을 바탕으로 상황에 맞는 보고서 초안을 빠르게 구성해보세요.</p></div><div class="intro-note"><span class="note-icon">✦</span><span>API 키는 이 탭의<br />세션에서만 사용됩니다.</span></div></div>
      <div class="workspace"><form class="panel input-panel" id="report-form"><div class="panel-heading"><div><span class="step">01</span><h2>이슈 정보 입력</h2></div><span class="required">필수 입력</span></div>
        <label class="field-label" for="query">키워드 또는 뉴스 기사 본문 <span>*</span></label><textarea id="query" placeholder="예: 생성형 AI 규제 동향\n또는 분석할 뉴스 기사 본문을 붙여 넣어주세요.">${state.query}</textarea><div class="field-hint"><span>핵심 키워드가 포함될수록 더 정확한 초안을 만들 수 있어요.</span><span id="char-count">${state.query.length}자</span></div>
        <div class="divider"></div><div class="panel-heading compact"><div><span class="step">02</span><h2>API 키 설정</h2></div><span class="save-state ${state.apiStatus}">${statusText}</span></div>
        <div class="api-key-box"><div class="key-grid">${keyField('openai', 'OpenAI', 'sk-••••••••••••••••••••')} ${keyField('gemini', 'Gemini', 'AIza••••••••••••••••••')}</div><p class="session-note"><span>♧</span> API 키는 <strong>sessionStorage</strong>에만 저장되며, 브라우저 탭을 닫으면 삭제됩니다.</p><div class="key-actions"><button type="button" class="secondary-button" id="save-session">세션 저장</button><button type="button" class="text-button" id="clear-session">세션 비우기</button></div></div>
        ${state.apiError ? `<div class="inline-error" role="alert">⚠ ${state.apiError}</div>` : ''}
        <div class="divider"></div><div class="panel-heading compact"><div><span class="step">03</span><h2>보고서 설정</h2></div></div>
        <fieldset><legend>보고서 유형</legend><div class="choice-grid"><label class="choice-card ${state.reportType === 'one-page' ? 'selected' : ''}"><input type="radio" name="reportType" value="one-page" ${state.reportType === 'one-page' ? 'checked' : ''}/><span class="radio-dot"></span><span><strong>보고용 1장 페이퍼</strong><small>핵심만 간결하게 정리</small></span></label><label class="choice-card ${state.reportType === 'situation' ? 'selected' : ''}"><input type="radio" name="reportType" value="situation" ${state.reportType === 'situation' ? 'checked' : ''}/><span class="radio-dot"></span><span><strong>현황-문제점-대응방향</strong><small>구조적으로 깊이 있게 정리</small></span></label></div></fieldset>
        <fieldset><legend>검색 기간</legend><div class="segmented">${[['7d','최근 7일'],['30d','최근 30일'],['1y','최근 1년'],['all','전체 기간']].map(([id,label]) => `<label class="segment ${state.period === id ? 'selected' : ''}"><input type="radio" name="period" value="${id}" ${state.period === id ? 'checked' : ''}/>${label}</label>`).join('')}</div></fieldset>
        <fieldset><legend>검색 소스 <small>복수 선택</small></legend><div class="source-grid">${sourceOptions.map(([id,label]) => `<label class="check-item"><input type="checkbox" name="source" value="${id}" ${state.sources.includes(id) ? 'checked' : ''}/><span class="checkmark">✓</span>${label}</label>`).join('')}</div></fieldset>
        <button class="generate-button" type="submit"><span>✦</span> 보고서 초안 생성 <b>→</b></button><button class="reset-button" type="button" id="reset-workspace">입력·결과 리셋</button><p class="privacy-note">입력·결과 리셋은 API 키를 유지합니다. 세션 비우기에서 API 키까지 삭제할 수 있습니다.</p>
      </form><section class="panel result-panel"><div class="panel-heading"><div><span class="step">04</span><h2>생성 결과</h2></div><span class="result-badge">PREVIEW</span></div><div class="result-body" id="result-body">${state.hasGenerated ? `<div class="result-content">${generateDraft(state)}</div>` : `<div class="empty-state"><div class="empty-icon">✦</div><h3>아직 생성된 초안이 없습니다.</h3><p>${missing.length ? 'API 키를 입력하고 세션 저장을 눌러주세요.<br />그 다음 보고서 초안을 생성할 수 있습니다.' : '왼쪽에 이슈를 입력하고<br />‘보고서 초안 생성’ 버튼을 눌러주세요.'}</p><div class="empty-line"></div><small>생성 결과에는 API 키가 표시되지 않습니다.</small></div>`}</div><div class="result-footer"><span><i></i> 예시 결과</span><span>키는 결과에 포함되지 않음</span></div></section></div>
    </main><footer><span>ISSUE RESPONSE DESK</span><span>Draft workspace · v0.2</span></footer>`;
  bindEvents();
}

function bindEvents() {
  const form = document.querySelector('#report-form');
  const query = document.querySelector('#query');
  query.addEventListener('input', (event) => { state.query = event.target.value; document.querySelector('#char-count').textContent = `${state.query.length}자`; });
  form.querySelectorAll('input[type="password"]').forEach((input) => input.addEventListener('input', (event) => { state.apiKeys[event.target.id.replace('-key', '')] = event.target.value; state.apiStatus = 'unsaved'; state.apiError = ''; updateSaveState(); }));
  form.addEventListener('change', (event) => { if (event.target.name === 'reportType') state.reportType = event.target.value; if (event.target.name === 'period') state.period = event.target.value; if (event.target.name === 'source') state.sources = [...form.querySelectorAll('input[name="source"]:checked')].map((input) => input.value); render(); });
  document.querySelector('#save-session').addEventListener('click', () => { saveSessionKeys(); render(); });
  document.querySelector('#clear-session').addEventListener('click', () => { clearSessionKeys(); render(); });
  document.querySelector('#reset-workspace').addEventListener('click', () => { state.query = ''; state.hasGenerated = false; state.apiError = ''; render(); });
  form.addEventListener('submit', (event) => { event.preventDefault(); const missing = missingProviders(); if (missing.length) { state.apiError = `${missing.join('·')} API 키를 입력한 뒤 세션 저장을 눌러주세요.`; state.apiStatus = 'unsaved'; render(); return; } if (!state.query.trim()) { state.apiError = '키워드 또는 뉴스 기사 본문을 입력해주세요.'; render(); return; } state.hasGenerated = true; state.apiError = ''; render(); document.querySelector('.result-panel').scrollIntoView({ behavior: 'smooth', block: 'start' }); });
}

function updateSaveState() { const el = document.querySelector('.save-state'); if (el) { el.textContent = '변경사항 있음'; el.className = 'save-state unsaved'; } }
render();

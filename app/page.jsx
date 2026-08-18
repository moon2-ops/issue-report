'use client';

import { useEffect, useState } from 'react';
import { saveReport } from '../src/lib/reportRepository';

const sources = [['public', '정부·공공기관'], ['research', '연구·학술'], ['news', '뉴스'], ['business', '기업'], ['global', '국제기구']];
const periodLabels = { '7d': '최근 7일', '30d': '최근 30일', '1y': '최근 1년', all: '전체 기간' };
const keyNames = { openai: 'OpenAI', gemini: 'Gemini' };

function citationText(text, sourceList) {
  const safe = (text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return safe.replace(/\[(\d+)\]/g, (match, n) => sourceList?.[Number(n) - 1] ? `<a href="${sourceList[Number(n) - 1].url}" target="_blank" rel="noreferrer">[${n}]</a>` : match).replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br />');
}

function ResultCard({ provider, result }) {
  if (!result) return null;
  return <article className={`provider-card ${result.ok ? 'success' : 'failure'}`}><div className="provider-card-head"><div><span className="provider-dot">{provider === 'openai' ? 'O' : 'G'}</span><h3>{keyNames[provider]} 결과</h3></div><span className="provider-status">{result.ok ? '성공' : '실패'}</span></div>{result.ok ? <><div className="provider-text" dangerouslySetInnerHTML={{ __html: `<p>${citationText(result.text, result.sources)}</p>` }} />{result.sources?.length ? <div className="references"><h4>참고 출처</h4><ol>{result.sources.map((source) => <li key={source.index}><a href={source.url} target="_blank" rel="noreferrer">[{source.index}] {source.title || source.url}</a></li>)}</ol></div> : null}</> : <p className="provider-error">{result.error}</p>}</article>;
}

export default function Home() {
  const [query, setQuery] = useState('');
  const [reportType, setReportType] = useState('one-page');
  const [period, setPeriod] = useState('30d');
  const [selectedSources, setSelectedSources] = useState(['public', 'research', 'news']);
  const [keys, setKeys] = useState({ openai: '', gemini: '' });
  const [template, setTemplate] = useState(null);
  const [templateLoading, setTemplateLoading] = useState(false);
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [savedReport, setSavedReport] = useState(null);

  useEffect(() => { try { setKeys({ openai: sessionStorage.getItem('issue-report.openai-api-key') || '', gemini: sessionStorage.getItem('issue-report.gemini-api-key') || '' }); } catch {} }, []);
  const updateKey = (provider, value) => setKeys((current) => ({ ...current, [provider]: value }));
  const toggleSource = (value) => setSelectedSources((current) => current.includes(value) ? current.filter((item) => item !== value) : [...current, value]);
  const saveKeys = () => { try { Object.entries(keys).forEach(([provider, value]) => value.trim() ? sessionStorage.setItem(`issue-report.${provider}-api-key`, value.trim()) : sessionStorage.removeItem(`issue-report.${provider}-api-key`)); setError('API 키를 현재 탭의 세션에 저장했습니다.'); } catch { setError('이 브라우저에서는 세션 저장을 사용할 수 없습니다.'); } };
  const clearSession = () => { try { sessionStorage.removeItem('issue-report.openai-api-key'); sessionStorage.removeItem('issue-report.gemini-api-key'); } catch {} setKeys({ openai: '', gemini: '' }); setTemplate(null); setResults(null); setError('세션과 API 키를 모두 비웠습니다.'); };
  const resetWorkspace = () => { setQuery(''); setResults(null); setError(''); };
  const reportPayload = () => ({ query, reportType, period, sources: selectedSources, template: template ? { fileName: template.fileName, markdown: template.markdown } : null, results });
  const saveCurrentReport = () => { try { const saved = saveReport(reportPayload()); setSavedReport(saved); setError('보고서를 현재 브라우저에 저장했습니다.'); } catch { setError('보고서를 저장하지 못했습니다. 브라우저 저장 공간을 확인해주세요.'); } };
  const openSavedReport = () => { if (!savedReport) { try { const saved = saveReport(reportPayload()); setSavedReport(saved); window.open(`/report-preview?id=${saved.id}`, '_blank', 'noopener,noreferrer'); } catch { setError('새 탭을 열 보고서를 저장하지 못했습니다.'); } return; } window.open(`/report-preview?id=${savedReport.id}`, '_blank', 'noopener,noreferrer'); };

  async function analyzeTemplate(event) {
    const file = event.target.files?.[0]; if (!file) return;
    setTemplateLoading(true); setTemplate(null); setError('');
    const formData = new FormData(); formData.append('file', file);
    try { const response = await fetch('/api/template', { method: 'POST', body: formData }); const payload = await response.json(); if (!response.ok || !payload.ok) throw new Error(payload.error || '문서 분석에 실패했습니다.'); setTemplate(payload.analysis); }
    catch (analysisError) { setError(analysisError.message || '문서 분석에 실패했습니다.'); }
    finally { setTemplateLoading(false); event.target.value = ''; }
  }

  async function submit(event) {
    event.preventDefault(); setError(''); setResults(null);
    if (!query.trim()) return setError('키워드 또는 뉴스 기사 본문을 입력해주세요.');
    if (!keys.openai.trim() && !keys.gemini.trim()) return setError('OpenAI 또는 Gemini API 키를 하나 이상 입력해주세요.');
    setLoading(true);
    try { const response = await fetch('/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ query, reportType, period, sources: selectedSources, openaiApiKey: keys.openai, geminiApiKey: keys.gemini, templateMarkdown: template?.markdown || '', templateFileName: template?.fileName || '' }) }); const payload = await response.json(); if (!response.ok && !payload.results) throw new Error(payload.error || '검색 요청에 실패했습니다.'); setResults(payload.results); if (payload.error) setError(payload.error); }
    catch (requestError) { setError(requestError.message || '검색 중 오류가 발생했습니다.'); }
    finally { setLoading(false); }
  }

  return <><header className="topbar"><div className="brand"><span className="brand-mark">IR</span><div><strong>이슈 대응·성과 보고서</strong><small>초안 생성기</small></div></div><div className="status"><span className="status-dot"></span>{loading ? '검색 중' : '초안 모드'}</div></header>
    <main className="page-shell"><div className="intro"><div><p className="eyebrow">ISSUE RESPONSE DESK</p><h1>이슈를 입력하면<br /><em>보고서의 뼈대</em>가 완성됩니다.</h1><p className="lede">OpenAI와 Gemini의 웹 검색 결과를 비교해 보고서 초안을 구성해보세요.</p></div><div className="intro-note"><span className="note-icon">✦</span><span>API 키와 업로드 양식은<br />이 탭의 세션에서만 사용됩니다.</span></div></div>
      <div className="workspace"><form className="panel input-panel" onSubmit={submit}><div className="panel-heading"><div><span className="step">01</span><h2>이슈 정보 입력</h2></div><span className="required">필수 입력</span></div><label className="field-label" htmlFor="query">키워드 또는 뉴스 기사 본문 <span>*</span></label><textarea id="query" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={'예: 생성형 AI 규제 동향\n또는 분석할 뉴스 기사 본문을 붙여 넣어주세요.'} /><div className="field-hint"><span>검색 기간·소스·업로드 양식이 생성 지침에 반영됩니다.</span><span>{query.length}자</span></div>
        <div className="divider"></div><div className="panel-heading compact"><div><span className="step">02</span><h2>API 키 설정</h2></div><span className="save-state">세션 전용</span></div><div className="api-key-box"><div className="key-grid">{['openai', 'gemini'].map((provider) => <div className="key-field" key={provider}><label className="field-label" htmlFor={`${provider}-key`}>{keyNames[provider]} API 키 <span>*</span></label><div className="key-input-wrap"><input id={`${provider}-key`} type="password" autoComplete="off" value={keys[provider]} onChange={(event) => updateKey(provider, event.target.value)} placeholder={provider === 'openai' ? 'sk-••••••••••••••••••••' : 'AIza••••••••••••••••••'} /><span className="key-lock">●●●</span></div></div>)}</div><p className="session-note"><span>♧</span> API 키는 <strong>sessionStorage</strong>에만 저장되며, 브라우저 탭을 닫으면 삭제됩니다.</p><div className="key-actions"><button type="button" className="secondary-button" onClick={saveKeys}>세션 저장</button><button type="button" className="text-button" onClick={clearSession}>세션 비우기</button></div></div>
        <div className="template-box"><div className="template-head"><div><span className="step">03</span><h2>보고서 양식 분석</h2></div><span className="template-supported">HWP · HWPX · DOCX · PDF · XLSX · XLS</span></div><p className="template-description">업로드한 문서의 제목·항목·문단 순서를 분석해 보고서 생성 지침에 반영합니다.</p><label className="upload-button"><input type="file" accept=".hwp,.hwpx,.docx,.pdf,.xlsx,.xls" onChange={analyzeTemplate} />{templateLoading ? '분석 중…' : '문서 양식 업로드'}</label>{template ? <div className="template-success"><span className="template-check">✓</span><div><strong>{template.fileName}</strong><small>분석 완료 · 보고서 생성에 반영됩니다.</small></div><button type="button" className="text-button" onClick={() => setTemplate(null)}>제거</button></div> : <small className="template-empty">선택 파일은 서버에서만 분석되며 결과에는 파일 내용이 표시되지 않습니다.</small>}</div>
        <div className="divider"></div><div className="panel-heading compact"><div><span className="step">04</span><h2>보고서 설정</h2></div></div><fieldset><legend>보고서 유형</legend><div className="choice-grid"><label className={`choice-card ${reportType === 'one-page' ? 'selected' : ''}`}><input type="radio" name="reportType" value="one-page" checked={reportType === 'one-page'} onChange={() => setReportType('one-page')} /><span className="radio-dot"></span><span><strong>보고용 1장 페이퍼</strong><small>핵심만 간결하게 정리</small></span></label><label className={`choice-card ${reportType === 'situation' ? 'selected' : ''}`}><input type="radio" name="reportType" value="situation" checked={reportType === 'situation'} onChange={() => setReportType('situation')} /><span className="radio-dot"></span><span><strong>현황-문제점-대응방향</strong><small>구조적으로 깊이 있게 정리</small></span></label></div></fieldset><fieldset><legend>검색 기간</legend><div className="segmented">{Object.entries(periodLabels).map(([id, label]) => <label className={`segment ${period === id ? 'selected' : ''}`} key={id}><input type="radio" name="period" value={id} checked={period === id} onChange={() => setPeriod(id)} />{label}</label>)}</div></fieldset><fieldset><legend>검색 소스 <small>복수 선택</small></legend><div className="source-grid">{sources.map(([id, label]) => <label className="check-item" key={id}><input type="checkbox" checked={selectedSources.includes(id)} onChange={() => toggleSource(id)} /><span className="checkmark">✓</span>{label}</label>)}</div></fieldset><button className="generate-button" type="submit" disabled={loading}><span>✦</span> {loading ? '두 검색 엔진에서 수집 중…' : '웹 검색 후 보고서 초안 생성'} <b>→</b></button><button className="reset-button" type="button" onClick={resetWorkspace}>입력·결과 리셋</button><p className="privacy-note">키는 서버 로그나 보고서 결과에 출력하지 않습니다. 요청 본문으로만 전달됩니다.</p>{error ? <div className="inline-error" role="alert">⚠ {error}</div> : null}</form>
        <section className="panel result-panel"><div className="panel-heading"><div><span className="step">05</span><h2>검색 결과</h2></div><span className="result-badge">{loading ? 'SEARCHING' : results ? 'LIVE SOURCES' : 'READY'}</span></div><div className="result-body">{loading ? <div className="empty-state"><div className="empty-icon spinning">✦</div><h3>두 검색 엔진을 동시에 조회하고 있습니다.</h3><p>최대 120초 동안 응답을 기다립니다.</p></div> : results ? <><div className="provider-results"><ResultCard provider="openai" result={results.openai} /><ResultCard provider="gemini" result={results.gemini} /></div><div className="report-actions"><button type="button" className="secondary-button" onClick={saveCurrentReport}>{savedReport ? '저장 완료' : '보고서 저장'}</button><button type="button" className="text-button" onClick={openSavedReport}>새 탭에서 확인 ↗</button></div></> : <div className="empty-state"><div className="empty-icon">✦</div><h3>아직 검색 결과가 없습니다.</h3><p>API 키와 이슈를 입력한 뒤<br />웹 검색 후 보고서 초안을 생성해주세요.</p><div className="empty-line"></div><small>업로드 양식이 있으면 구조를 유지해 작성합니다.</small></div>}</div><div className="result-footer"><span><i></i> OpenAI / Gemini 분리 표시</span><span>출처 최대 20개</span></div></section></div></main><footer><span>ISSUE RESPONSE DESK</span><span>Node.js Route Handler · v0.4</span></footer></>;
}

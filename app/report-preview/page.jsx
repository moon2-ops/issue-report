'use client';

import { useEffect, useState } from 'react';
import { getReport } from '../../src/lib/reportRepository';

function renderText(text) { return (text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\[(\d+)\]/g, '<strong>[$1]</strong>').replace(/\n/g, '<br />'); }

function ProviderPreview({ name, result }) {
  if (!result) return null;
  return <article className={`preview-provider ${result.ok ? '' : 'failed'}`}><div className="preview-provider-head"><h2>{name}</h2><span>{result.ok ? '성공' : '실패'}</span></div>{result.ok ? <div className="preview-copy" dangerouslySetInnerHTML={{ __html: renderText(result.text) }} /> : <p className="provider-error">{result.error}</p>}{result.sources?.length ? <div className="preview-references"><h3>참고 출처</h3><ol>{result.sources.map((source) => <li key={source.index}><a href={source.url} target="_blank" rel="noreferrer">[{source.index}] {source.title || source.url}</a></li>)}</ol></div> : null}</article>;
}

export default function ReportPreview() {
  const [report, setReport] = useState(null);
  useEffect(() => { const id = new URLSearchParams(window.location.search).get('id'); if (id) setReport(getReport(id)); }, []);
  if (!report) return <main className="preview-shell"><div className="preview-empty"><span className="brand-mark">IR</span><h1>저장된 보고서를 찾을 수 없습니다.</h1><p>원래 화면에서 보고서를 먼저 저장해주세요.</p></div></main>;
  return <main className="preview-shell"><header className="preview-header"><div className="brand"><span className="brand-mark">IR</span><div><strong>이슈 대응·성과 보고서</strong><small>저장 보고서 미리보기</small></div></div><button className="text-button" onClick={() => window.print()}>인쇄 / PDF 저장</button></header><section className="preview-title"><p className="eyebrow">SAVED REPORT</p><h1>{report.query}</h1><p>{report.reportType === 'situation' ? '현황-문제점-대응방향' : '보고용 1장 페이퍼'} · {report.savedAt ? new Date(report.savedAt).toLocaleString('ko-KR') : ''}</p>{report.template?.fileName ? <span className="preview-template">양식 반영: {report.template.fileName}</span> : null}</section><section className="preview-results"><ProviderPreview name="OpenAI 결과" result={report.results?.openai} /><ProviderPreview name="Gemini 결과" result={report.results?.gemini} /></section></main>;
}

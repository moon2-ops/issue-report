export const runtime = 'nodejs';
export const maxDuration = 120;

const OPENAI_MODEL = 'gpt-5.6-luna';
const GEMINI_MODEL = 'gemini-3.5-flash-lite';
const MAX_SOURCES = 20;
const periodText = { '7d': '최근 7일', '30d': '최근 30일', '1y': '최근 1년', all: '전체 기간' };
const sourceText = { public: '정부·공공기관', research: '연구·학술', news: '뉴스', business: '기업', global: '국제기구' };
const allowedDomains = { public: ['go.kr', 'gov', 'gov.uk', 'europa.eu'], research: ['nature.com', 'science.org', 'pubmed.ncbi.nlm.nih.gov', 'arxiv.org'], news: ['reuters.com', 'apnews.com', 'bbc.com', 'yonhapnews.co.kr'], business: ['sec.gov', 'samsung.com', 'microsoft.com', 'google.com'], global: ['un.org', 'oecd.org', 'who.int', 'worldbank.org'] };

function timeoutSignal(ms = 120000) { const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), ms); return { signal: controller.signal, clear: () => clearTimeout(timer) }; }
function cleanUrl(rawUrl) { try { const url = new URL(rawUrl); [...url.searchParams.keys()].forEach((key) => { if (/^(utm_|fbclid$|gclid$)/i.test(key)) url.searchParams.delete(key); }); url.hash = ''; url.pathname = url.pathname.replace(/\/+$/, '') || '/'; return url.toString(); } catch { return null; } }
function uniqueSources(items) { const seen = new Set(); return items.filter((item) => { const url = cleanUrl(item.url); if (!url) return false; const key = url.toLowerCase(); if (seen.has(key)) return false; seen.add(key); item.url = url; return true; }).slice(0, MAX_SOURCES).map((item, index) => ({ ...item, index: index + 1 })); }
function safeError(error, apiKey, provider) { const message = String(error?.message || `${provider} 요청에 실패했습니다.`).replaceAll(apiKey, '[redacted]'); return message.length > 500 ? `${message.slice(0, 500)}…` : message; }
function instructions({ query, reportType, period, sources, templateMarkdown, templateFileName }) { const labels = sources.map((source) => sourceText[source]).filter(Boolean); const template = templateMarkdown ? `\n\n업로드 양식(${templateFileName || '문서'}) 분석 결과:\n---\n${templateMarkdown.slice(0, 30000)}\n---\n위 양식의 제목, 항목명, 문단 순서, 표 구조를 최대한 유지해 보고서를 작성하세요. 양식에 있는 빈칸이나 placeholder는 검색 근거로 채우고, 양식에 없는 항목은 꼭 필요한 경우에만 추가하세요.` : ''; return `이슈: ${query}\n보고서 유형: ${reportType === 'situation' ? '현황-문제점-대응방향' : '보고용 1장 페이퍼'}\n검색 기간: ${periodText[period] || period}에 공개된 자료를 우선 반영하고, 오래된 자료는 현재 맥락에 필요할 때만 사용하세요.\n검색 소스 유형: ${labels.join(', ') || '전체 공개 소스'}${template}\n\n위 조건으로 웹 검색을 수행하고 한국어 보고서 초안을 작성하세요. 업로드 양식이 있으면 그 구조를 최우선으로 따르되, 최종 내용에는 다음 정보가 빠지지 않도록 하세요: 제목, 핵심 요약, 현황, 문제점, 대응방향, 효과성, 시사점, 참고 출처. 각 근거 문장 끝에는 제공된 출처를 [1], [2] 형태로 표시하세요. 검색 결과에 근거가 없는 내용은 추정하지 말고 불확실성을 표시하세요. 참고 출처 목록은 본문 인용 번호와 일치시켜 작성하세요.`; }

function openaiDomains(sources) { return [...new Set(sources.flatMap((source) => allowedDomains[source] || []))]; }
function extractOpenai(response) {
  const output = response.output || [];
  const textParts = []; const citations = [];
  output.forEach((item) => (item.content || []).forEach((content) => { if (content.type === 'output_text' && content.text) { textParts.push(content.text); (content.annotations || []).forEach((annotation) => { const url = annotation.url || annotation.target?.url; if (url) citations.push({ url, title: annotation.title || annotation.url }); }); } }));
  if (!textParts.length && response.output_text) textParts.push(response.output_text);
  const sources = uniqueSources(citations); let text = textParts.join('\n\n'); const positions = [];
  output.forEach((item) => (item.content || []).forEach((content) => (content.annotations || []).forEach((annotation) => { const url = annotation.url || annotation.target?.url; const source = sources.find((candidate) => cleanUrl(candidate.url) === cleanUrl(url)); if (source && typeof annotation.end_index === 'number') positions.push({ end: annotation.end_index, marker: `[${source.index}]` }); })));
  positions.sort((a, b) => b.end - a.end).forEach(({ end, marker }) => { text = `${text.slice(0, end)} ${marker}${text.slice(end)}`; });
  return { text, sources };
}

function extractGemini(response) {
  const candidate = response.candidates?.[0]; const text = candidate?.content?.parts?.map((part) => part.text || '').join('') || '';
  const chunks = candidate?.groundingMetadata?.groundingChunks || []; const supports = candidate?.groundingMetadata?.groundingSupports || [];
  const sources = uniqueSources(chunks.map((chunk) => ({ url: chunk.web?.uri, title: chunk.web?.title })).filter((item) => item.url));
  let citedText = text;
  [...supports].sort((a, b) => (b.segment?.endIndex || 0) - (a.segment?.endIndex || 0)).forEach((support) => { const end = support.segment?.endIndex; if (typeof end !== 'number') return; const nums = (support.groundingChunkIndices || []).map((chunkIndex) => { const source = sources.find((item) => chunks[chunkIndex]?.web?.uri && cleanUrl(chunks[chunkIndex].web.uri) === item.url); return source?.index; }).filter(Boolean); if (nums.length) citedText = `${citedText.slice(0, end)} ${nums.map((num) => `[${num}]`).join(' ')}${citedText.slice(end)}`; });
  return { text: citedText, sources };
}

async function callOpenai(apiKey, prompt, sources) {
  const timer = timeoutSignal(); try { const response = await fetch('https://api.openai.com/v1/responses', { method: 'POST', signal: timer.signal, headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: OPENAI_MODEL, input: prompt, tools: [{ type: 'web_search', filters: { allowed_domains: openaiDomains(sources) }, search_context_size: 'high' }], max_output_tokens: 5000 }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error?.message || `OpenAI 응답 오류 (${response.status})`); return { ok: true, ...extractOpenai(data) }; } catch (error) { return { ok: false, error: error.name === 'AbortError' ? '120초 타임아웃이 발생했습니다.' : error.message || 'OpenAI 요청에 실패했습니다.' }; } finally { timer.clear(); }
}

async function callGemini(apiKey, prompt) {
  const timer = timeoutSignal(); try { const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`, { method: 'POST', signal: timer.signal, headers: { 'x-goog-api-key': apiKey, 'Content-Type': 'application/json' }, body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], tools: [{ google_search: {} }], generationConfig: { maxOutputTokens: 5000 } }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error?.message || `Gemini 응답 오류 (${response.status})`); return { ok: true, ...extractGemini(data) }; } catch (error) { return { ok: false, error: error.name === 'AbortError' ? '120초 타임아웃이 발생했습니다.' : error.message || 'Gemini 요청에 실패했습니다.' }; } finally { timer.clear(); }
}

export async function POST(request) {
  try {
    const body = await request.json(); const { query, reportType = 'one-page', period = '30d', sources = [], openaiApiKey = '', geminiApiKey = '', templateMarkdown = '', templateFileName = '' } = body;
    if (!query?.trim()) return Response.json({ error: '검색어가 필요합니다.' }, { status: 400 });
    if (!openaiApiKey.trim() && !geminiApiKey.trim()) return Response.json({ error: 'OpenAI 또는 Gemini API 키를 하나 이상 입력해주세요.' }, { status: 400 });
    const prompt = instructions({ query: query.trim(), reportType, period, sources, templateMarkdown, templateFileName });
    const calls = []; if (openaiApiKey.trim()) calls.push(['openai', callOpenai(openaiApiKey.trim(), prompt, sources)]); if (geminiApiKey.trim()) calls.push(['gemini', callGemini(geminiApiKey.trim(), prompt)]);
    const settled = await Promise.all(calls.map(async ([provider, promise]) => [provider, await promise])); const results = Object.fromEntries(settled); const succeeded = Object.values(results).some((result) => result.ok);
    return Response.json({ results, partial: succeeded && Object.values(results).some((result) => !result.ok) });
  } catch (error) { return Response.json({ error: error.message || '검색 Route Handler에서 오류가 발생했습니다.' }, { status: 500 }); }
}

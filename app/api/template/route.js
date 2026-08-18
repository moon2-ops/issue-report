export const runtime = 'nodejs';
export const maxDuration = 120;
import 'cfb';

const SUPPORTED = new Set(['hwp', 'hwpx', 'docx', 'pdf', 'xlsx', 'xls']);
const MAX_FILE_SIZE = 25 * 1024 * 1024;

function extensionOf(name) { return name.toLowerCase().split('.').pop() || ''; }
function errorMessage(error, extension) {
  const reason = error?.message || '문서 내부 구조를 읽지 못했습니다.';
  return `${extension.toUpperCase()} 파일 분석에 실패했습니다: ${reason}`;
}

function compactAnalysis(result, fileName, extension) {
  if (!result?.success) throw new Error(result?.error?.message || result?.error?.code || 'kordoc이 문서 분석에 실패했습니다.');
  const markdown = String(result.markdown || '').slice(0, 60000);
  const blocks = Array.isArray(result.blocks) ? result.blocks.slice(0, 500).map((block) => ({ type: block.type, text: block.text, level: block.level, pageNumber: block.pageNumber, rows: block.rows })) : [];
  const metadata = result.metadata || {};
  return { fileName, extension, markdown, blocks, metadata: { title: metadata.title, author: metadata.author, pageCount: metadata.pageCount, pageMode: metadata.pageMode }, analyzedAt: new Date().toISOString() };
}

export async function POST(request) {
  let fileName = '업로드 파일'; let extension = '';
  try {
    const formData = await request.formData(); const file = formData.get('file');
    if (!file || typeof file.arrayBuffer !== 'function') return Response.json({ ok: false, error: '분석할 파일을 선택해주세요.' }, { status: 400 });
    fileName = file.name || fileName; extension = extensionOf(fileName);
    if (!SUPPORTED.has(extension)) return Response.json({ ok: false, error: `지원하지 않는 파일 형식입니다. 지원 형식: ${[...SUPPORTED].map((item) => `.${item}`).join(', ')}` }, { status: 415 });
    if (file.size > MAX_FILE_SIZE) return Response.json({ ok: false, error: '파일 크기는 25MB 이하만 업로드할 수 있습니다.' }, { status: 413 });
    const { parse } = await import('kordoc');
    const result = await parse(Buffer.from(await file.arrayBuffer()), { ocr: extension === 'pdf' });
    const analysis = compactAnalysis(result, fileName, extension);
    return Response.json({ ok: true, analysis });
  } catch (error) {
    return Response.json({ ok: false, fileName, extension, error: errorMessage(error, extension || '문서') }, { status: 422 });
  }
}

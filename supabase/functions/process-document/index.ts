import { createClient } from 'npm:@supabase/supabase-js@2';
import { getDocument } from 'npm:pdfjs-dist@4.10.38/legacy/build/pdf.mjs';
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (request.method !== 'POST') return json({ error: 'Method not allowed.' }, 405);
  const authorization = request.headers.get('Authorization');
  if (!authorization) return json({ error: 'Authentication required.' }, 401);
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!supabaseUrl || !anonKey) return json({ error: 'Document processor is not configured.' }, 500);
  const client = createClient(supabaseUrl, anonKey, { global: { headers: { Authorization: authorization } } });
  const { data: { user }, error: authError } = await client.auth.getUser();
  if (authError || !user) return json({ error: 'Your session is invalid or expired.' }, 401);
  try {
    const form = await request.formData();
    const file = form.get('file');
    if (!(file instanceof File) || (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf'))) {
      return json({ error: 'Upload a valid PDF file.' }, 400);
    }
    if (file.size > 15 * 1024 * 1024) return json({ error: 'PDFs must be 15 MB or smaller.' }, 413);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const pdf = await getDocument({ data: bytes, useWorkerFetch: false, isEvalSupported: false, disableFontFace: true }).promise;
    if (pdf.numPages > 100) return json({ error: 'PDFs are limited to 100 pages.' }, 413);
    const pages: string[] = [];
    const scannedPages: number[] = [];
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const text = content.items.map((item: { str?: string; hasEOL?: boolean }) => `${item.str ?? ''}${item.hasEOL ? '\n' : ' '}`).join('').replace(/[ \t]+\n/g, '\n').trim();
      if (!text) scannedPages.push(pageNumber);
      pages.push(text);
    }
    const text = pages.map((page, index) => `Page ${index + 1}\n${page}`).join('\n\n').trim();
    const warnings = scannedPages.length ? [`${scannedPages.length} page(s) contain no extractable text. OCR is required for those scanned pages.`] : [];
    if (!text) warnings.push('No selectable text was found. This PDF may consist entirely of scanned images.');
    return json({ text, pageCount: pdf.numPages, scannedPages, warnings });
  } catch (error) {
    console.error('PDF extraction failed', error);
    return json({ error: 'The PDF could not be read. Try exporting it again or importing a text-based PDF.' }, 422);
  }
});

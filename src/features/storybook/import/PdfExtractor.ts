export const PDF_IMPORT_LIMIT_BYTES = 15 * 1024 * 1024;
export const PDF_IMPORT_MAX_PAGES = 100;
export interface PdfImportResult { text: string; pageCount: number; scannedPages: number[]; warnings: string[]; }
export async function extractPdf(file: File): Promise<PdfImportResult> {
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) throw new Error('Choose a PDF document.');
  if (file.size > PDF_IMPORT_LIMIT_BYTES) throw new Error('PDFs must be 15 MB or smaller.');
  const { data, error } = await (await import('@/lib/supabase')).requireSupabase().functions.invoke('process-document', { body: (() => { const form = new FormData(); form.append('file', file, file.name); return form; })() });
  if (error) throw new Error(error.message || 'PDF conversion failed.');
  if (!data || typeof data.text !== 'string') throw new Error('The PDF processor returned an invalid response.');
  return data as PdfImportResult;
}

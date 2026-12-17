import { Injectable } from '@nestjs/common';
import * as mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';
import * as XLSX from 'xlsx';

const EMAIL_REGEX = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

@Injectable()
export class DocumentParserService {
  extractEmailsFromText(text: string): string[] {
    const matches = text.match(EMAIL_REGEX) ?? [];
    const unique = new Set(matches.map((m) => m.trim().toLowerCase()));
    return Array.from(unique);
  }

  async parseBuffer(
    buffer: Buffer,
    fileName: string,
    mimeType: string,
  ): Promise<{ text: string; emails: string[] }> {
    const lower = fileName.toLowerCase();
    let text = '';

    if (lower.endsWith('.pdf') || mimeType === 'application/pdf') {
      const parser = new PDFParse({ data: buffer });
      try {
        const parsed = await parser.getText();
        text = parsed.text || '';
      } finally {
        await parser.destroy().catch(() => undefined);
      }
    } else if (
      lower.endsWith('.xlsx') ||
      lower.endsWith('.xls') ||
      mimeType.includes('spreadsheetml') ||
      mimeType.includes('ms-excel')
    ) {
      const workbook = XLSX.read(buffer, { type: 'buffer' });
      const parts: string[] = [];
      for (const sheetName of workbook.SheetNames) {
        const sheet = workbook.Sheets[sheetName];
        if (sheet) {
          parts.push(XLSX.utils.sheet_to_csv(sheet));
        }
      }
      text = parts.join('\n');
    } else if (
      lower.endsWith('.docx') ||
      mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
    ) {
      const result = await mammoth.extractRawText({ buffer });
      text = result.value || '';
    } else {
      text = buffer.toString('utf8');
    }

    const emails = this.extractEmailsFromText(text);
    return { text: text.slice(0, 1500), emails };
  }
}

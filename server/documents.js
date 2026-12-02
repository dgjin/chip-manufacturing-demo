import path from 'node:path';
import mammoth from 'mammoth';
import multer from 'multer';
import { PDFParse } from 'pdf-parse';
import WordExtractor from 'word-extractor';
import { HttpError } from './errors.js';

export const MAX_DOCUMENT_SIZE = 12 * 1024 * 1024;
export const MAX_DOCUMENT_TEXT_LENGTH = 50000;

const mimeTypes = {
  '.pdf': ['application/pdf'],
  '.doc': ['application/msword'],
  '.docx': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
  '.txt': ['text/plain', 'application/octet-stream'],
  '.md': ['text/markdown', 'text/plain', 'text/x-markdown', 'application/octet-stream'],
};

const TEXT_EXTENSIONS = new Set(['.txt', '.md']);

export const documentUpload = multer({
  storage: multer.memoryStorage(),
  defParamCharset: 'utf8',
  limits: { fileSize: MAX_DOCUMENT_SIZE, files: 1, fields: 0 },
});

function matchesSignature(extension, buffer) {
  // 文本文件没有固定文件头：能按 UTF-8 解码且不含 NUL 即可
  if (TEXT_EXTENSIONS.has(extension)) {
    if (buffer.includes(0)) return false;
    try {
      new TextDecoder('utf-8', { fatal: true }).decode(buffer);
      return true;
    } catch {
      return false;
    }
  }
  if (extension === '.pdf') return buffer.subarray(0, 5).toString() === '%PDF-';
  if (extension === '.doc') {
    return buffer
      .subarray(0, 8)
      .equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]));
  }
  return (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    [0x03, 0x05, 0x07].includes(buffer[2]) &&
    [0x04, 0x06, 0x08].includes(buffer[3])
  );
}

async function extractPdf(buffer) {
  const parser = new PDFParse({ data: buffer });
  try {
    const result = await parser.getText({ pageJoiner: '' });
    return result.text;
  } finally {
    await parser.destroy();
  }
}

function normalizeText(value) {
  return value
    .replace(/\0/g, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\t ]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export async function extractDocument(file) {
  if (!file?.buffer?.length)
    throw new HttpError(400, '请选择要导入的 PDF、DOC、DOCX、TXT 或 MD 文件');
  // 文件名需要去掉控制字符，这是有意的正则。
  // eslint-disable-next-line no-control-regex
  const name = file.originalname.replace(/[\u0000-\u001f\u007f]/g, '').trim();
  if (!name || name.length > 255) throw new HttpError(400, '文档文件名无效');
  const extension = path.extname(name).toLowerCase();
  if (!mimeTypes[extension] || !mimeTypes[extension].includes(file.mimetype)) {
    throw new HttpError(400, '仅支持 PDF、DOC、DOCX、TXT、MD 文件，请检查文件格式');
  }
  if (!matchesSignature(extension, file.buffer)) {
    throw new HttpError(400, '文件内容与扩展名不匹配，请重新选择有效文档');
  }

  let rawText;
  try {
    if (TEXT_EXTENSIONS.has(extension)) {
      rawText = file.buffer.toString('utf8').replace(/^\uFEFF/, '');
    } else if (extension === '.pdf') {
      rawText = await extractPdf(file.buffer);
    } else if (extension === '.docx') {
      rawText = (await mammoth.extractRawText({ buffer: file.buffer })).value;
    } else {
      rawText = (await new WordExtractor().extract(file.buffer)).getBody();
    }
  } catch {
    throw new HttpError(400, '无法读取该文档，请确认文件未损坏且未加密');
  }

  const text = normalizeText(rawText || '');
  if (!text) {
    throw new HttpError(400, '文档中没有可提取的文字；扫描版 PDF 请先进行 OCR');
  }
  if (text.length > MAX_DOCUMENT_TEXT_LENGTH) {
    throw new HttpError(400, '文档提取文字超过 50,000 字符，请拆分或精简后再导入');
  }
  return { name, text, characterCount: text.length };
}

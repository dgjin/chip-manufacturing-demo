import type { Lesson } from '@/types/learning';

const UNIT_PATTERN =
  /(℃|°C|%|倍|nm|μm|um|mm|cm|g\/L|mg\/L|MPa|psi|rpm|Å\/min|Å|lx|cd\/m²|RH|kN|N|mL\/min|L\/min|kPa|Pa|kV|V|mA|W|Hz|kHz|GHz|ppm|ppb|小时|分钟|秒|天|s|min|h)/;

export function extractClaimsFromTexts(texts: string[]): string[] {
  const seen = new Set<string>();
  const claims: string[] = [];
  for (const text of texts) {
    for (const raw of text.split(/(?<=[。！？；\n])/)) {
      const sentence = raw.replace(/\s+/g, ' ').trim();
      if (sentence.length < 8 || sentence.length > 150) continue;
      if (!/\d/.test(sentence) || !UNIT_PATTERN.test(sentence)) continue;
      if (seen.has(sentence)) continue;
      seen.add(sentence);
      claims.push(sentence);
      if (claims.length >= 5) return claims;
    }
  }
  return claims;
}

/**
 * 把正文里带数字和单位的句子挑出来，提示用户重点核对。
 * 这不是事实核查，只是把“具体参数”显性化，避免读者把典型值当成标准值。
 */
export function extractParameterClaims(lesson: Lesson): string[] {
  return extractClaimsFromTexts([
    ...lesson.sections.map((section) => section.content),
    lesson.example,
    ...(lesson.demos?.flatMap((demo) => demo.steps.map((step) => step.detail)) ?? []),
  ]);
}

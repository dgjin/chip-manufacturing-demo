import { describe, expect, it } from 'vitest';
import { extractClaimsFromTexts } from './contentTrust';

describe('extractClaimsFromTexts', () => {
  it('keeps sentences with numbers and units, dedupes, and caps at five', () => {
    const text =
      '温度控制在 25–35℃，时间 30–120 秒。温度控制在 25–35℃，时间 30–120 秒。' +
      '拉伸倍率 4–6 倍。环境照度低于 50 lx。压力 0.3 MPa。速度 15 mm/s。' +
      '透过率 42%–46%。这条没有单位但有三步。';
    const claims = extractClaimsFromTexts([text]);
    expect(claims).toHaveLength(5);
    expect(claims[0]).toContain('25–35℃');
    expect(new Set(claims).size).toBe(claims.length);
  });

  it('ignores sentences without a number or unit', () => {
    const claims = extractClaimsFromTexts([
      '这是一段普通解释，没有参数。',
      '步骤一：先检查外观。',
      '步骤二：再记录结果。',
    ]);
    expect(claims).toEqual([]);
  });

  it('splits by Chinese punctuation and newlines', () => {
    const claims = extractClaimsFromTexts(['第一句 10 秒。第二句 20 分钟！第三句 30%？']);
    expect(claims).toHaveLength(3);
  });
});

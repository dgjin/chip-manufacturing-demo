import { describe, expect, it } from 'vitest';
import { adhesivePeel, implantProfile } from './simulations';

describe('implantProfile', () => {
  it('deepens with energy', () => {
    expect(implantProfile(100, 20, 7).depthNm).toBeGreaterThan(implantProfile(20, 20, 7).depthNm);
  });

  it('raises concentration with dose at the same depth', () => {
    const low = implantProfile(40, 10, 7);
    const high = implantProfile(40, 80, 7);
    expect(high.depthNm).toBe(low.depthNm);
    expect(high.concentration).toBeGreaterThan(low.concentration);
  });

  it('flags channeling when the tilt is too small', () => {
    expect(implantProfile(40, 20, 1).channeling).toBe(true);
    expect(implantProfile(40, 20, 7).channeling).toBe(false);
    expect(implantProfile(40, 20, 1).depthNm).toBeGreaterThan(implantProfile(40, 20, 7).depthNm);
  });
});

describe('adhesivePeel', () => {
  it('rises with coating weight', () => {
    expect(adhesivePeel(50, 120).peelN).toBeGreaterThan(adhesivePeel(15, 120).peelN);
  });

  it('peaks near the cure plateau and drops when over-cured', () => {
    const plateau = adhesivePeel(25, 120).peelN;
    expect(adhesivePeel(25, 60).peelN).toBeLessThan(plateau);
    expect(adhesivePeel(25, 240).peelN).toBeLessThan(plateau);
  });

  it('labels under- and over-cure states', () => {
    expect(adhesivePeel(25, 60).status).toContain('欠交联');
    expect(adhesivePeel(25, 240).status).toContain('过交联');
  });
});

describe('error bands', () => {
  it('brackets the typical value', () => {
    const implant = implantProfile(80, 20, 7);
    expect(implant.depthBand[0]).toBeLessThan(implant.depthNm);
    expect(implant.depthBand[1]).toBeGreaterThan(implant.depthNm);
    const peel = adhesivePeel(30, 120);
    expect(peel.peelBand[0]).toBeLessThan(peel.peelN);
    expect(peel.peelBand[1]).toBeGreaterThan(peel.peelN);
  });
});

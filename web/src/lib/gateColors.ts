import type { GateKey } from '../data/types';

/** 문 색은 원과 점에만 써요(글자는 ink). 메모 1절 gate-east·south·north */
export const GATE_COLOR: Record<GateKey, string> = {
  south2: 'var(--gate-south)',
  north2: 'var(--gate-north)',
  east2: 'var(--gate-east)',
};

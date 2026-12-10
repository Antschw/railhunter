import type { IdfMode } from './types.ts';

export interface IDFLineDef {
  code: string; // IDFM res_com e.g. 'METRO 1', 'RER A', 'TRAIN H'
  name: string; // Display label e.g. 'Métro 1', 'RER A', 'Ligne H'
  shortName: string; // e.g. '1', 'A', 'H'
  mode: 'METRO' | 'RER' | 'TRAIN' | 'TRAMWAY';
  modeLabel: IdfMode;
  color: string; // Hex color
  textColor: string;
}

export const IDF_LINES: IDFLineDef[] = [
  // ================= Métro (Charte Officielle IDFM / RATP) =================
  { code: 'METRO 1', name: 'Métro 1', shortName: '1', mode: 'METRO', modeLabel: 'Métro', color: '#FFCE00', textColor: '#000000' },
  { code: 'METRO 2', name: 'Métro 2', shortName: '2', mode: 'METRO', modeLabel: 'Métro', color: '#0064B0', textColor: '#ffffff' },
  { code: 'METRO 3', name: 'Métro 3', shortName: '3', mode: 'METRO', modeLabel: 'Métro', color: '#9F9825', textColor: '#ffffff' },
  { code: 'METRO 3bis', name: 'Métro 3bis', shortName: '3bis', mode: 'METRO', modeLabel: 'Métro', color: '#98D4E2', textColor: '#000000' },
  { code: 'METRO 4', name: 'Métro 4', shortName: '4', mode: 'METRO', modeLabel: 'Métro', color: '#C04191', textColor: '#ffffff' },
  { code: 'METRO 5', name: 'Métro 5', shortName: '5', mode: 'METRO', modeLabel: 'Métro', color: '#F28E42', textColor: '#ffffff' },
  { code: 'METRO 6', name: 'Métro 6', shortName: '6', mode: 'METRO', modeLabel: 'Métro', color: '#83C491', textColor: '#000000' },
  { code: 'METRO 7', name: 'Métro 7', shortName: '7', mode: 'METRO', modeLabel: 'Métro', color: '#F3A4BA', textColor: '#000000' },
  { code: 'METRO 7bis', name: 'Métro 7bis', shortName: '7bis', mode: 'METRO', modeLabel: 'Métro', color: '#83C491', textColor: '#000000' },
  { code: 'METRO 8', name: 'Métro 8', shortName: '8', mode: 'METRO', modeLabel: 'Métro', color: '#CEADD2', textColor: '#000000' },
  { code: 'METRO 9', name: 'Métro 9', shortName: '9', mode: 'METRO', modeLabel: 'Métro', color: '#D5C900', textColor: '#000000' },
  { code: 'METRO 10', name: 'Métro 10', shortName: '10', mode: 'METRO', modeLabel: 'Métro', color: '#E3B32A', textColor: '#ffffff' },
  { code: 'METRO 11', name: 'Métro 11', shortName: '11', mode: 'METRO', modeLabel: 'Métro', color: '#8D5E2A', textColor: '#ffffff' },
  { code: 'METRO 12', name: 'Métro 12', shortName: '12', mode: 'METRO', modeLabel: 'Métro', color: '#00814F', textColor: '#ffffff' },
  { code: 'METRO 13', name: 'Métro 13', shortName: '13', mode: 'METRO', modeLabel: 'Métro', color: '#98D4E2', textColor: '#000000' },
  { code: 'METRO 14', name: 'Métro 14', shortName: '14', mode: 'METRO', modeLabel: 'Métro', color: '#662483', textColor: '#ffffff' },

  // ================= RER =================
  { code: 'RER A', name: 'RER A', shortName: 'A', mode: 'RER', modeLabel: 'RER', color: '#E3051C', textColor: '#ffffff' },
  { code: 'RER B', name: 'RER B', shortName: 'B', mode: 'RER', modeLabel: 'RER', color: '#5291CE', textColor: '#ffffff' },
  { code: 'RER C', name: 'RER C', shortName: 'C', mode: 'RER', modeLabel: 'RER', color: '#FFCE00', textColor: '#000000' },
  { code: 'RER D', name: 'RER D', shortName: 'D', mode: 'RER', modeLabel: 'RER', color: '#00814F', textColor: '#ffffff' },
  { code: 'RER E', name: 'RER E', shortName: 'E', mode: 'RER', modeLabel: 'RER', color: '#C04191', textColor: '#ffffff' },

  // ================= Transilien =================
  { code: 'TRAIN H', name: 'Transilien H', shortName: 'H', mode: 'TRAIN', modeLabel: 'Transilien', color: '#8D5E2A', textColor: '#ffffff' },
  { code: 'TRAIN J', name: 'Transilien J', shortName: 'J', mode: 'TRAIN', modeLabel: 'Transilien', color: '#D5C900', textColor: '#000000' },
  { code: 'TRAIN K', name: 'Transilien K', shortName: 'K', mode: 'TRAIN', modeLabel: 'Transilien', color: '#9F9825', textColor: '#ffffff' },
  { code: 'TRAIN L', name: 'Transilien L', shortName: 'L', mode: 'TRAIN', modeLabel: 'Transilien', color: '#CEADD2', textColor: '#000000' },
  { code: 'TRAIN N', name: 'Transilien N', shortName: 'N', mode: 'TRAIN', modeLabel: 'Transilien', color: '#00A88F', textColor: '#ffffff' },
  { code: 'TRAIN P', name: 'Transilien P', shortName: 'P', mode: 'TRAIN', modeLabel: 'Transilien', color: '#F28E42', textColor: '#000000' },
  { code: 'TRAIN R', name: 'Transilien R', shortName: 'R', mode: 'TRAIN', modeLabel: 'Transilien', color: '#F3A4BA', textColor: '#000000' },
  { code: 'TRAIN U', name: 'Transilien U', shortName: 'U', mode: 'TRAIN', modeLabel: 'Transilien', color: '#B90845', textColor: '#ffffff' },
  { code: 'TRAIN V', name: 'Transilien V', shortName: 'V', mode: 'TRAIN', modeLabel: 'Transilien', color: '#9F9825', textColor: '#ffffff' },

  // ================= Tramway =================
  { code: 'TRAM 1', name: 'Tramway T1', shortName: 'T1', mode: 'TRAMWAY', modeLabel: 'Tramway', color: '#0064B0', textColor: '#ffffff' },
  { code: 'TRAM 2', name: 'Tramway T2', shortName: 'T2', mode: 'TRAMWAY', modeLabel: 'Tramway', color: '#C04191', textColor: '#ffffff' },
  { code: 'TRAM 3a', name: 'Tramway T3a', shortName: 'T3a', mode: 'TRAMWAY', modeLabel: 'Tramway', color: '#F28E42', textColor: '#ffffff' },
  { code: 'TRAM 3b', name: 'Tramway T3b', shortName: 'T3b', mode: 'TRAMWAY', modeLabel: 'Tramway', color: '#00814F', textColor: '#ffffff' },
  { code: 'TRAM 4', name: 'Tramway T4', shortName: 'T4', mode: 'TRAMWAY', modeLabel: 'Tramway', color: '#E3B32A', textColor: '#ffffff' },
  { code: 'TRAM 5', name: 'Tramway T5', shortName: 'T5', mode: 'TRAMWAY', modeLabel: 'Tramway', color: '#662483', textColor: '#ffffff' },
  { code: 'TRAM 6', name: 'Tramway T6', shortName: 'T6', mode: 'TRAMWAY', modeLabel: 'Tramway', color: '#E3051C', textColor: '#ffffff' },
  { code: 'TRAM 7', name: 'Tramway T7', shortName: 'T7', mode: 'TRAMWAY', modeLabel: 'Tramway', color: '#8D5E2A', textColor: '#ffffff' },
  { code: 'TRAM 8', name: 'Tramway T8', shortName: 'T8', mode: 'TRAMWAY', modeLabel: 'Tramway', color: '#9F9825', textColor: '#ffffff' },
  { code: 'TRAM 9', name: 'Tramway T9', shortName: 'T9', mode: 'TRAMWAY', modeLabel: 'Tramway', color: '#5291CE', textColor: '#ffffff' },
  { code: 'TRAM 10', name: 'Tramway T10', shortName: 'T10', mode: 'TRAMWAY', modeLabel: 'Tramway', color: '#9F9825', textColor: '#ffffff' },
  { code: 'TRAM 11', name: 'Tramway T11', shortName: 'T11', mode: 'TRAMWAY', modeLabel: 'Tramway', color: '#F28E42', textColor: '#ffffff' },
  { code: 'TRAM 12', name: 'Tramway T12', shortName: 'T12', mode: 'TRAMWAY', modeLabel: 'Tramway', color: '#B90845', textColor: '#ffffff' },
  { code: 'TRAM 13', name: 'Tramway T13', shortName: 'T13', mode: 'TRAMWAY', modeLabel: 'Tramway', color: '#8D5E2A', textColor: '#ffffff' },
  { code: 'TRAM 14', name: 'Tramway T14', shortName: 'T14', mode: 'TRAMWAY', modeLabel: 'Tramway', color: '#00A88F', textColor: '#ffffff' },
];

function normLineKey(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

const LINE_LOOKUP = new Map<string, IDFLineDef>();

for (const line of IDF_LINES) {
  LINE_LOOKUP.set(line.code, line);
  LINE_LOOKUP.set(line.name, line);
  LINE_LOOKUP.set(normLineKey(line.code), line);
  LINE_LOOKUP.set(normLineKey(line.name), line);
  // Also register short forms e.g. "m1", "t1", "h", "a"
  if (line.mode === 'METRO') {
    LINE_LOOKUP.set(`m${normLineKey(line.shortName)}`, line);
    LINE_LOOKUP.set(`metro${normLineKey(line.shortName)}`, line);
  } else if (line.mode === 'RER') {
    LINE_LOOKUP.set(`rer${normLineKey(line.shortName)}`, line);
  } else if (line.mode === 'TRAIN') {
    LINE_LOOKUP.set(`train${normLineKey(line.shortName)}`, line);
    LINE_LOOKUP.set(`transilien${normLineKey(line.shortName)}`, line);
    LINE_LOOKUP.set(`ligne${normLineKey(line.shortName)}`, line);
  } else if (line.mode === 'TRAMWAY') {
    LINE_LOOKUP.set(`tram${normLineKey(line.shortName)}`, line);
    LINE_LOOKUP.set(`tramway${normLineKey(line.shortName)}`, line);
    LINE_LOOKUP.set(normLineKey(line.shortName), line);
  }
}

export function getIdfLine(codeOrName: string): IDFLineDef | undefined {
  if (!codeOrName) return undefined;
  const direct = LINE_LOOKUP.get(codeOrName);
  if (direct) return direct;
  return LINE_LOOKUP.get(normLineKey(codeOrName));
}

export function getIdfLineColor(code: string): string {
  return getIdfLine(code)?.color ?? '#0284c7';
}

export function getIdfLineLabel(code: string): string {
  return getIdfLine(code)?.name ?? code;
}

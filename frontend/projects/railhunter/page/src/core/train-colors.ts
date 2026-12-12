import type { TrainType } from './models';

/**
 * Colour of each kind of train on maps and charts.
 *
 * @remarks Data, not theme: a journey keeps its colour whatever the theme, like the official line colours.
 */
export const TRAIN_COLORS: Readonly<Record<TrainType, string>> = {
  TGV: '#C8102E',
  TER: '#059669',
  NIGHT_TRAIN: '#3730A3',
  INTERCITES: '#EA580C',
  METRO: '#EAB308',
  RER: '#E11D48',
  TRANSILIEN: '#0D9488',
  TRAMWAY: '#3B82F6',
};

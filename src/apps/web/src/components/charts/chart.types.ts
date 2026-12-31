export type CurveColor = 'accent' | 'blue' | 'green' | 'amber';

export interface CurveSeries {
  values: ReadonlyArray<number | null>;
  color?: CurveColor;
  area?: boolean;
  label?: string;
}

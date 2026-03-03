export type PageSize = 'A4_LANDSCAPE' | 'LETTER_LANDSCAPE';
export type FitMode = 'contain' | 'cover' | 'stretch';
export type Align = 'left' | 'center' | 'right';
export type FontWeight = 'normal' | 'bold';
export type ElementRole =
  | 'student_name'
  | 'professor_name'
  | 'certificate_title'
  | 'signature'
  | 'date'
  | 'course_title'
  | 'custom_text';

export interface LayoutElement {
  id: string;
  type: 'text' | 'image';
  role: ElementRole;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation?: number;
  fontSize?: number;
  fontFamily?: string;
  fontWeight?: FontWeight;
  align?: Align;
  color?: string;
  imageFit?: FitMode;
  staticText?: string;
}

export interface LayoutJson {
  page_size: PageSize;
  background_fit_mode: FitMode;
  units: 'normalized';
  elements: LayoutElement[];
}

export interface AssetResponse {
  asset_id: string;
  url: string;
}

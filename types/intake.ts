// Intake Form Configuration Types

/**
 * Translatable text with support for unlimited languages
 * Key is language code (e.g., 'en', 'es', 'zh', 'ar')
 */
export interface TranslatableText {
  [languageCode: string]: string;
}

/**
 * Option for radio/checkbox question types
 */
export interface QuestionOption {
  id: string;
  value: string;
  label: TranslatableText;
}

/**
 * Question types supported by the form builder
 */
export type QuestionType =
  | 'text'
  | 'textarea'
  | 'date'
  | 'number'
  | 'radio'
  | 'checkbox'
  | 'scale'
  | 'body_selector';

/**
 * A single question in the intake form
 */
export interface Question {
  id: string;
  type: QuestionType;
  order: number;
  required: boolean;
  label: TranslatableText;
  description?: TranslatableText;
  placeholder?: TranslatableText;
  options?: QuestionOption[];
  // For scale type
  minValue?: number;
  maxValue?: number;
  minLabel?: TranslatableText;
  maxLabel?: TranslatableText;
  // For body_selector type
  bodyParts?: string[];
  locations?: string[];
  // Field key for form data mapping
  fieldKey?: string;
}

/**
 * A page/section in the intake form
 */
export interface FormPage {
  id: string;
  order: number;
  title: TranslatableText;
  description?: TranslatableText;
  icon?: string;
  questions: Question[];
}

/**
 * Complete intake form configuration for a client
 */
export interface IntakeFormConfig {
  id?: string;
  clientId: string;
  formName: string;
  supportedLanguages: string[];
  defaultLanguage: string;
  pages: FormPage[];
  isDefault?: boolean;
  createdAt?: Date | any;
  updatedAt?: Date | any;
  createdBy?: string;
  updatedBy?: string;
}

/**
 * Language display info
 */
export interface LanguageInfo {
  code: string;
  name: string;
  nativeName: string;
}

/**
 * Common languages with display names
 */
export const COMMON_LANGUAGES: LanguageInfo[] = [
  { code: 'en', name: 'English', nativeName: 'English' },
  { code: 'es', name: 'Spanish', nativeName: 'Español' },
  { code: 'zh', name: 'Chinese', nativeName: '中文' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português' },
  { code: 'fr', name: 'French', nativeName: 'Français' },
  { code: 'de', name: 'German', nativeName: 'Deutsch' },
  { code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt' },
  { code: 'ko', name: 'Korean', nativeName: '한국어' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  { code: 'tl', name: 'Tagalog', nativeName: 'Tagalog' },
  { code: 'it', name: 'Italian', nativeName: 'Italiano' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語' },
  { code: 'pl', name: 'Polish', nativeName: 'Polski' },
];

/**
 * Get language display name
 */
export function getLanguageName(code: string): string {
  const lang = COMMON_LANGUAGES.find(l => l.code === code);
  return lang ? lang.name : code.toUpperCase();
}

/**
 * Question type display names
 */
export const QUESTION_TYPE_LABELS: Record<QuestionType, string> = {
  text: 'Short Text',
  textarea: 'Long Text',
  date: 'Date',
  number: 'Number',
  radio: 'Single Choice',
  checkbox: 'Multiple Choice',
  scale: 'Scale',
  body_selector: 'Body Part Selector',
};

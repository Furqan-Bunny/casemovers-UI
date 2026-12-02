'use client';

import { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { QuestionRenderer } from './question-renderers';
import type { IntakeFormConfig, FormPage, Question } from '@/types/intake';
import { translateText } from '@/lib/translate';
import {
  ChevronRight,
  ChevronLeft,
  CheckCircle2,
  Shield,
  AlertCircle,
  Calendar,
  User,
  Activity,
  Stethoscope,
  Brain,
  Heart,
  Bone,
  Globe,
  ChevronDown
} from 'lucide-react';

import { Loader } from '@/components/ui/loader';
// Language display info with native names
const LANGUAGE_INFO: Record<string, { name: string; nativeName: string; flag: string }> = {
  en: { name: 'English', nativeName: 'English', flag: '🇺🇸' },
  es: { name: 'Spanish', nativeName: 'Español', flag: '🇪🇸' },
  pt: { name: 'Portuguese', nativeName: 'Português', flag: '🇧🇷' },
  zh: { name: 'Chinese', nativeName: '中文', flag: '🇨🇳' },
  ar: { name: 'Arabic', nativeName: 'العربية', flag: '🇸🇦' },
  hi: { name: 'Hindi', nativeName: 'हिन्दी', flag: '🇮🇳' },
  fr: { name: 'French', nativeName: 'Français', flag: '🇫🇷' },
  de: { name: 'German', nativeName: 'Deutsch', flag: '🇩🇪' },
  ko: { name: 'Korean', nativeName: '한국어', flag: '🇰🇷' },
  vi: { name: 'Vietnamese', nativeName: 'Tiếng Việt', flag: '🇻🇳' },
  tl: { name: 'Tagalog', nativeName: 'Tagalog', flag: '🇵🇭' },
  ru: { name: 'Russian', nativeName: 'Русский', flag: '🇷🇺' },
  ja: { name: 'Japanese', nativeName: '日本語', flag: '🇯🇵' },
  it: { name: 'Italian', nativeName: 'Italiano', flag: '🇮🇹' },
  pl: { name: 'Polish', nativeName: 'Polski', flag: '🇵🇱' },
};

// Icon mapping for pages
const PAGE_ICONS: Record<string, any> = {
  Calendar,
  User,
  Activity,
  Stethoscope,
  Brain,
  Heart,
  Bone,
  Shield
};

interface DynamicFormRendererProps {
  config: IntakeFormConfig;
  language: string;
  initialData?: Record<string, any>;
  onSubmit: (formData: Record<string, any>) => Promise<void>;
  patientName?: string;
}

export function DynamicFormRenderer({
  config,
  language,
  initialData = {},
  onSubmit,
  patientName
}: DynamicFormRendererProps) {
  const [currentPageIndex, setCurrentPageIndex] = useState(0);
  const [formData, setFormData] = useState<Record<string, any>>(initialData);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [validationErrors, setValidationErrors] = useState<Record<string, boolean>>({});
  const [showValidationError, setShowValidationError] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState(language || config.defaultLanguage);
  const [showLanguageMenu, setShowLanguageMenu] = useState(false);
  const [isTranslating, setIsTranslating] = useState(false);
  const [translatedTexts, setTranslatedTexts] = useState<Record<string, string>>({});

  // Always show language selector for auto-translation
  const showLanguageSelector = true;

  const totalPages = config.pages.length;
  const currentPage = config.pages[currentPageIndex];
  const progress = ((currentPageIndex + 1) / totalPages) * 100;

  // Get icon component for current page
  const getPageIcon = (iconName?: string) => {
    if (!iconName) return Activity;
    return PAGE_ICONS[iconName] || Activity;
  };

  const IconComponent = getPageIcon(currentPage?.icon);

  // Helper to get translated text (checks cache first, falls back to original)
  const getText = (text: { [key: string]: string } | undefined, fallback: string = ''): string => {
    if (!text) return fallback;
    const originalText = text[config.defaultLanguage] || text['en'] || Object.values(text)[0] || fallback;

    // If same as default language, return original
    if (selectedLanguage === config.defaultLanguage || selectedLanguage === 'en') {
      return originalText;
    }

    // Check if we have a manual translation
    if (text[selectedLanguage]) {
      return text[selectedLanguage];
    }

    // Check auto-translation cache
    const cacheKey = `${originalText}`;
    if (translatedTexts[cacheKey]) {
      return translatedTexts[cacheKey];
    }

    return originalText;
  };

  // Get current language info
  const currentLangInfo = LANGUAGE_INFO[selectedLanguage] || { name: selectedLanguage, nativeName: selectedLanguage, flag: '🌐' };

  // All available languages for selection
  const availableLanguages = Object.keys(LANGUAGE_INFO);

  // Auto-translate current page content when language changes
  const translateCurrentPage = useCallback(async () => {
    if (selectedLanguage === config.defaultLanguage || selectedLanguage === 'en') {
      return;
    }

    setIsTranslating(true);
    const textsToTranslate: string[] = [];
    const textKeys: string[] = [];

    // Collect all texts from current page
    if (currentPage?.title) {
      const titleText = currentPage.title[config.defaultLanguage] || currentPage.title['en'] || Object.values(currentPage.title)[0];
      if (titleText && !translatedTexts[titleText]) {
        textsToTranslate.push(titleText);
        textKeys.push(titleText);
      }
    }

    if (currentPage?.description) {
      const descText = currentPage.description[config.defaultLanguage] || currentPage.description['en'] || Object.values(currentPage.description)[0];
      if (descText && !translatedTexts[descText]) {
        textsToTranslate.push(descText);
        textKeys.push(descText);
      }
    }

    // Collect question texts
    currentPage?.questions?.forEach(question => {
      const labelText = question.label[config.defaultLanguage] || question.label['en'] || Object.values(question.label)[0];
      if (labelText && !translatedTexts[labelText]) {
        textsToTranslate.push(labelText);
        textKeys.push(labelText);
      }

      // Translate options
      question.options?.forEach(option => {
        const optionText = option.label[config.defaultLanguage] || option.label['en'] || Object.values(option.label)[0];
        if (optionText && !translatedTexts[optionText]) {
          textsToTranslate.push(optionText);
          textKeys.push(optionText);
        }
      });
    });

    // Translate all collected texts
    if (textsToTranslate.length > 0) {
      try {
        const translations = await Promise.all(
          textsToTranslate.map(text =>
            translateText(text, 'en', selectedLanguage)
          )
        );

        const newTranslations: Record<string, string> = {};
        textKeys.forEach((key, index) => {
          newTranslations[key] = translations[index];
        });

        setTranslatedTexts(prev => ({ ...prev, ...newTranslations }));
      } catch (error) {
        console.error('Translation error:', error);
      }
    }

    setIsTranslating(false);
  }, [selectedLanguage, currentPage, config.defaultLanguage, translatedTexts]);

  // Translate when language or page changes
  useEffect(() => {
    translateCurrentPage();
  }, [selectedLanguage, currentPageIndex]);

  // Get value for a question (using fieldKey if available, otherwise question id)
  const getQuestionValue = (question: Question) => {
    const key = question.fieldKey || question.id;
    return formData[key];
  };

  // Set value for a question
  const setQuestionValue = (question: Question, value: any) => {
    const key = question.fieldKey || question.id;
    setFormData(prev => ({ ...prev, [key]: value }));
    // Clear validation error when user fills the field
    if (validationErrors[key]) {
      setValidationErrors(prev => ({ ...prev, [key]: false }));
      setShowValidationError(false);
    }
  };

  // Check if a question has a valid value
  const isQuestionFilled = (question: Question): boolean => {
    const key = question.fieldKey || question.id;
    const value = formData[key];

    if (value === undefined || value === null || value === '') {
      return false;
    }

    // For arrays (checkbox type), check if at least one item selected
    if (Array.isArray(value)) {
      return value.length > 0;
    }

    // For objects (body_selector type), check if at least one key has value
    if (typeof value === 'object') {
      return Object.keys(value).length > 0;
    }

    return true;
  };

  // Validate current page - returns true if all required fields are filled
  const validateCurrentPage = (): boolean => {
    const questions = currentPage?.questions || [];
    const errors: Record<string, boolean> = {};
    let hasErrors = false;

    questions.forEach(question => {
      if (question.required && !isQuestionFilled(question)) {
        const key = question.fieldKey || question.id;
        errors[key] = true;
        hasErrors = true;
      }
    });

    setValidationErrors(errors);
    setShowValidationError(hasErrors);
    return !hasErrors;
  };

  // Navigation handlers
  const handleNext = () => {
    // Validate current page before proceeding
    if (!validateCurrentPage()) {
      // Scroll to top to show error message
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (currentPageIndex < totalPages - 1) {
      setCurrentPageIndex(currentPageIndex + 1);
      setShowValidationError(false);
      setValidationErrors({});
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleBack = () => {
    if (currentPageIndex > 0) {
      setCurrentPageIndex(currentPageIndex - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSubmit = async () => {
    // Validate current page before submitting
    if (!validateCurrentPage()) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    try {
      await onSubmit(formData);
      setSubmitted(true);
    } catch (error: any) {
      setSubmitError(error.message || 'Failed to submit form. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Submitted state
  if (submitted) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50 flex items-center justify-center p-4">
        <div className="absolute inset-0 overflow-hidden pointer-events-none">
          <div className="absolute top-20 left-20 w-72 h-72 rounded-full mix-blend-multiply filter blur-3xl opacity-20 animate-pulse" style={{ background: '#2B8C82' }} />
          <div className="absolute bottom-20 right-20 w-72 h-72 rounded-full mix-blend-multiply filter blur-3xl opacity-20 animate-pulse" style={{ background: '#1A365D' }} />
        </div>

        <Card className="w-full max-w-md text-center shadow-2xl border-0 relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-2" style={{ background: 'linear-gradient(to right, #2B8C82, #1A365D)' }} />
          <CardContent className="pt-12 pb-10 px-8">
            <div className="w-20 h-20 rounded-full flex items-center justify-center mx-auto mb-6 shadow-lg" style={{ background: 'linear-gradient(135deg, #2B8C82, #1A365D)' }}>
              <CheckCircle2 className="w-10 h-10 text-white" />
            </div>
            <h1 className="text-3xl font-bold text-gray-900 mb-3">Thank You!</h1>
            <p className="text-gray-600 text-lg leading-relaxed">
              Your intake form has been submitted successfully. Your medical provider will review your information shortly.
            </p>
            <div className="mt-8 pt-6 border-t border-gray-100">
              <Image
                src="/logo.png"
                alt="CaseMovers"
                width={180}
                height={50}
                className="mx-auto opacity-60 h-12 w-auto"
              />
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Check if current page has no questions (info page)
  const isInfoPage = !currentPage?.questions || currentPage.questions.length === 0;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-blue-50">
      {/* Background decorations */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 rounded-full mix-blend-multiply filter blur-3xl opacity-20" style={{ background: '#2B8C82' }} />
        <div className="absolute -bottom-40 -left-40 w-80 h-80 rounded-full mix-blend-multiply filter blur-3xl opacity-20" style={{ background: '#1A365D' }} />
      </div>

      {/* Header */}
      <header className="bg-white/80 backdrop-blur-md border-b border-gray-100 sticky top-0 z-50">
        <div className="max-w-2xl mx-auto px-4 py-4">
          {/* Logo and Language Selector Row */}
          <div className="flex items-center justify-between mb-4">
            <div className="w-24" /> {/* Spacer for centering */}
            <Image
              src="/logo.png"
              alt="CaseMovers"
              width={220}
              height={60}
              className="h-14 w-auto"
              priority
            />
            {/* Language Selector - Always show for auto-translation */}
            <div className="relative w-28 flex justify-end">
              <button
                onClick={() => setShowLanguageMenu(!showLanguageMenu)}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-gray-100 hover:bg-gray-200 transition-colors text-sm font-medium text-gray-700"
                disabled={isTranslating}
              >
                {isTranslating ? (
                  <Loader className="w-4 h-4" />
                ) : (
                  <span className="text-base">{currentLangInfo.flag}</span>
                )}
                <ChevronDown className="w-4 h-4" />
              </button>

              {/* Language Dropdown Menu */}
              {showLanguageMenu && (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowLanguageMenu(false)}
                  />
                  <div className="absolute right-0 top-full mt-2 bg-white rounded-xl shadow-xl border border-gray-200 py-2 z-50 min-w-[200px] max-h-[400px] overflow-y-auto">
                    {availableLanguages.map((langCode) => {
                      const langInfo = LANGUAGE_INFO[langCode];
                      const isSelected = langCode === selectedLanguage;
                      return (
                        <button
                          key={langCode}
                          onClick={() => {
                            setSelectedLanguage(langCode);
                            setShowLanguageMenu(false);
                          }}
                          className={`w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-gray-50 transition-colors ${
                            isSelected ? 'bg-[#2B8C82]/10 text-[#2B8C82]' : 'text-gray-700'
                          }`}
                        >
                          <span className="text-lg">{langInfo.flag}</span>
                          <div className="flex-1">
                            <div className="font-medium">{langInfo.nativeName}</div>
                            {langInfo.nativeName !== langInfo.name && (
                              <div className="text-xs text-gray-500">{langInfo.name}</div>
                            )}
                          </div>
                          {isSelected && (
                            <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Progress section */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-gray-500 font-medium">{config.formName}</span>
              <span className="text-gray-900 font-semibold">Step {currentPageIndex + 1} of {totalPages}</span>
            </div>

            {/* Progress bar */}
            <div className="relative h-2 bg-gray-100 rounded-full overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 rounded-full transition-all duration-500 ease-out"
                style={{ width: `${progress}%`, background: 'linear-gradient(to right, #2B8C82, #1A365D)' }}
              />
            </div>

            {/* Step indicators */}
            <div className="flex justify-between pt-1">
              {Array.from({ length: totalPages }, (_, i) => (
                <div
                  key={i}
                  className="w-2 h-2 rounded-full transition-all duration-300"
                  style={{ background: i <= currentPageIndex ? 'linear-gradient(to right, #2B8C82, #1A365D)' : '#e5e7eb' }}
                />
              ))}
            </div>
          </div>
        </div>
      </header>

      {/* Form Content */}
      <main className="max-w-2xl mx-auto px-4 py-8 relative">
        <Card className="shadow-xl border-0 overflow-hidden">
          {/* Card header gradient */}
          <div className="h-1.5" style={{ background: 'linear-gradient(to right, #2B8C82, #1A365D)' }} />

          <CardContent className="p-6 md:p-8 relative">
            {/* Translation Loading Overlay */}
            {isTranslating && (
              <div className="absolute inset-0 bg-white/80 backdrop-blur-sm flex items-center justify-center z-10 rounded-xl">
                <div className="text-center">
                  <Loader className="w-8 h-8 mx-auto mb-2" style={{ color: '#2B8C82' }} />
                  <p className="text-gray-600 font-medium">Translating...</p>
                </div>
              </div>
            )}

            {/* Page Header */}
            <div className="text-center mb-8">
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center mx-auto mb-4 shadow-sm" style={{ background: 'linear-gradient(135deg, #2B8C82, #1A365D)' }}>
                <IconComponent className="w-8 h-8 text-white" />
              </div>
              <h2 className="text-2xl font-bold text-gray-900">
                {getText(currentPage?.title, `Page ${currentPageIndex + 1}`)}
              </h2>
              {currentPage?.description && (
                <p className="text-gray-500 mt-2">
                  {getText(currentPage.description)}
                </p>
              )}
            </div>

            {/* Validation Error Message */}
            {showValidationError && (
              <div className="mb-6 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-500 mt-0.5 flex-shrink-0" />
                <p className="text-sm text-red-700">Please fill in all required fields before proceeding.</p>
              </div>
            )}

            {/* Info page content */}
            {isInfoPage && (
              <div className="bg-[#2B8C82]/10 border-2 border-[#2B8C82]/30 rounded-2xl p-6 text-center">
                <Activity className="w-12 h-12 mx-auto mb-4" style={{ color: '#2B8C82' }} />
                <p className="text-gray-700 text-lg leading-relaxed">
                  {getText(currentPage?.description) || 'Continue to the next page to proceed.'}
                </p>
              </div>
            )}

            {/* Questions */}
            {!isInfoPage && (
              <div className="space-y-6">
                {currentPage?.questions
                  .sort((a, b) => a.order - b.order)
                  .map((question) => {
                    const key = question.fieldKey || question.id;
                    const hasError = validationErrors[key];
                    return (
                      <div
                        key={question.id}
                        className={`animate-in fade-in duration-500 ${hasError ? 'p-4 -m-4 rounded-xl bg-red-50/50 border-2 border-red-200' : ''}`}
                      >
                        <QuestionRenderer
                          question={question}
                          value={getQuestionValue(question)}
                          onChange={(value) => setQuestionValue(question, value)}
                          language={selectedLanguage}
                          defaultLanguage={config.defaultLanguage}
                          translatedTexts={translatedTexts}
                        />
                        {hasError && (
                          <p className="text-red-500 text-sm mt-2 flex items-center gap-1">
                            <AlertCircle className="w-4 h-4" />
                            This field is required
                          </p>
                        )}
                      </div>
                    );
                  })}
              </div>
            )}

            {/* Final page note */}
            {currentPageIndex === totalPages - 1 && !isInfoPage && (
              <div className="bg-[#2B8C82]/10 border border-[#2B8C82]/30 rounded-2xl p-4 mt-6">
                <p className="text-sm text-center" style={{ color: '#1A365D' }}>
                  You're almost done! Click <strong>Submit Form</strong> to complete your intake.
                </p>
              </div>
            )}

            {/* Submit error */}
            {submitError && (
              <div className="mt-4 p-4 bg-red-50 border border-red-200 rounded-xl flex items-start gap-3">
                <AlertCircle className="w-5 h-5 text-red-500 mt-0.5 flex-shrink-0" />
                <p className="text-sm text-red-700">{submitError}</p>
              </div>
            )}

            {/* Navigation Buttons */}
            <div className="flex justify-between mt-10 pt-6 border-t border-gray-100">
              <Button
                variant="outline"
                onClick={handleBack}
                disabled={currentPageIndex === 0}
                className="h-12 px-6 rounded-xl border-2 font-medium"
              >
                <ChevronLeft className="w-5 h-5 mr-1" />
                Back
              </Button>

              {currentPageIndex < totalPages - 1 ? (
                <Button
                  onClick={handleNext}
                  className="h-12 px-8 rounded-xl font-medium hover:opacity-90 transition-opacity shadow-lg text-white"
                  style={{ background: 'linear-gradient(to right, #2B8C82, #1A365D)' }}
                >
                  Next
                  <ChevronRight className="w-5 h-5 ml-1" />
                </Button>
              ) : (
                <Button
                  onClick={handleSubmit}
                  disabled={submitting}
                  className="h-12 px-8 rounded-xl font-medium hover:opacity-90 transition-opacity shadow-lg text-white"
                  style={{ background: 'linear-gradient(to right, #2B8C82, #1A365D)' }}
                >
                  {submitting ? (
                    <>
                      <Loader className="w-5 h-5 mr-2" />
                      Submitting...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-5 h-5 mr-2" />
                      Submit Form
                    </>
                  )}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Footer */}
        <div className="text-center mt-8 pb-8">
          <p className="text-sm text-gray-400 flex items-center justify-center gap-2">
            <Shield className="w-4 h-4" />
            Your information is secure and protected
          </p>
        </div>
      </main>
    </div>
  );
}

'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Checkbox } from '@/components/ui/checkbox';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import type { Question, TranslatableText } from '@/types/intake';

interface QuestionRendererProps {
  question: Question;
  value: any;
  onChange: (value: any) => void;
  language: string;
  defaultLanguage: string;
  translatedTexts?: Record<string, string>;
}

// Helper to get translated text (supports auto-translation cache)
const getText = (
  text: TranslatableText | undefined,
  language: string,
  defaultLanguage: string,
  translatedTexts?: Record<string, string>
): string => {
  if (!text) return '';

  // First check if manual translation exists
  if (text[language]) {
    return text[language];
  }

  // Get original text
  const originalText = text[defaultLanguage] || text['en'] || Object.values(text)[0] || '';

  // If same language or no original, return original
  if (language === defaultLanguage || language === 'en' || !originalText) {
    return originalText;
  }

  // Check auto-translation cache
  if (translatedTexts && translatedTexts[originalText]) {
    return translatedTexts[originalText];
  }

  return originalText;
};

// Text Input Renderer
export function TextQuestionRenderer({ question, value, onChange, language, defaultLanguage, translatedTexts }: QuestionRendererProps) {
  return (
    <div className="space-y-3">
      <Label className="text-base font-medium text-gray-700">
        {getText(question.label, language, defaultLanguage, translatedTexts)}
        {question.required && <span className="text-red-500 ml-1">*</span>}
      </Label>
      {question.description && (
        <p className="text-sm text-gray-500 -mt-1">
          {getText(question.description, language, defaultLanguage, translatedTexts)}
        </p>
      )}
      <Input
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder={getText(question.placeholder, language, defaultLanguage, translatedTexts)}
        className="h-14 text-lg border-2 border-gray-200 focus:border-[#2B8C82] rounded-xl"
      />
    </div>
  );
}

// Textarea Renderer
export function TextareaQuestionRenderer({ question, value, onChange, language, defaultLanguage, translatedTexts }: QuestionRendererProps) {
  return (
    <div className="space-y-3">
      <Label className="text-base font-medium text-gray-700">
        {getText(question.label, language, defaultLanguage, translatedTexts)}
        {question.required && <span className="text-red-500 ml-1">*</span>}
      </Label>
      {question.description && (
        <p className="text-sm text-gray-500 -mt-1">
          {getText(question.description, language, defaultLanguage, translatedTexts)}
        </p>
      )}
      <Textarea
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        placeholder={getText(question.placeholder, language, defaultLanguage, translatedTexts)}
        className="min-h-[120px] text-lg border-2 border-gray-200 focus:border-[#2B8C82] rounded-xl"
      />
    </div>
  );
}

// Date Input Renderer
export function DateQuestionRenderer({ question, value, onChange, language, defaultLanguage, translatedTexts }: QuestionRendererProps) {
  return (
    <div className="space-y-3">
      <Label className="text-base font-medium text-gray-700">
        {getText(question.label, language, defaultLanguage, translatedTexts)}
        {question.required && <span className="text-red-500 ml-1">*</span>}
      </Label>
      {question.description && (
        <p className="text-sm text-gray-500 -mt-1">
          {getText(question.description, language, defaultLanguage, translatedTexts)}
        </p>
      )}
      <Input
        type="date"
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        className="h-14 text-lg border-2 border-gray-200 focus:border-[#2B8C82] rounded-xl"
      />
    </div>
  );
}

// Number Input Renderer
export function NumberQuestionRenderer({ question, value, onChange, language, defaultLanguage, translatedTexts }: QuestionRendererProps) {
  return (
    <div className="space-y-3">
      <Label className="text-base font-medium text-gray-700">
        {getText(question.label, language, defaultLanguage, translatedTexts)}
        {question.required && <span className="text-red-500 ml-1">*</span>}
      </Label>
      {question.description && (
        <p className="text-sm text-gray-500 -mt-1">
          {getText(question.description, language, defaultLanguage, translatedTexts)}
        </p>
      )}
      <Input
        type="number"
        value={value || ''}
        onChange={(e) => onChange(e.target.value)}
        min={question.minValue}
        max={question.maxValue}
        className="h-14 text-lg border-2 border-gray-200 focus:border-[#2B8C82] rounded-xl"
      />
    </div>
  );
}

// Radio (Single Choice) Renderer
export function RadioQuestionRenderer({ question, value, onChange, language, defaultLanguage, translatedTexts }: QuestionRendererProps) {
  return (
    <div className="space-y-3">
      <Label className="text-base font-medium text-gray-700">
        {getText(question.label, language, defaultLanguage, translatedTexts)}
        {question.required && <span className="text-red-500 ml-1">*</span>}
      </Label>
      {question.description && (
        <p className="text-sm text-gray-500 -mt-1">
          {getText(question.description, language, defaultLanguage, translatedTexts)}
        </p>
      )}
      <RadioGroup
        value={value || ''}
        onValueChange={onChange}
        className="grid grid-cols-3 gap-3"
      >
        {question.options?.map((option) => (
          <div key={option.id}>
            <RadioGroupItem value={option.value} id={`${question.id}-${option.id}`} className="peer sr-only" />
            <Label
              htmlFor={`${question.id}-${option.id}`}
              className="flex items-center justify-center p-4 border-2 border-gray-200 rounded-xl cursor-pointer transition-all peer-data-[state=checked]:border-[#2B8C82] peer-data-[state=checked]:bg-[#2B8C82]/10 peer-data-[state=checked]:text-[#1A365D] hover:bg-gray-50 font-medium"
            >
              {getText(option.label, language, defaultLanguage, translatedTexts)}
            </Label>
          </div>
        ))}
      </RadioGroup>
    </div>
  );
}

// Checkbox (Multiple Choice) Renderer
export function CheckboxQuestionRenderer({ question, value, onChange, language, defaultLanguage, translatedTexts }: QuestionRendererProps) {
  const selectedValues: string[] = Array.isArray(value) ? value : [];

  const handleCheckboxChange = (optionValue: string, checked: boolean) => {
    if (checked) {
      onChange([...selectedValues, optionValue]);
    } else {
      onChange(selectedValues.filter(v => v !== optionValue));
    }
  };

  return (
    <div className="space-y-3">
      <Label className="text-base font-medium text-gray-700">
        {getText(question.label, language, defaultLanguage, translatedTexts)}
        {question.required && <span className="text-red-500 ml-1">*</span>}
      </Label>
      {question.description && (
        <p className="text-sm text-gray-500 -mt-1">
          {getText(question.description, language, defaultLanguage, translatedTexts)}
        </p>
      )}
      <div className="grid grid-cols-1 gap-2">
        {question.options?.map((option) => {
          const isChecked = selectedValues.includes(option.value);
          return (
            <div
              key={option.id}
              onClick={() => handleCheckboxChange(option.value, !isChecked)}
              className={`flex items-center gap-3 p-4 border-2 rounded-xl cursor-pointer transition-all ${
                isChecked
                  ? 'border-[#2B8C82] bg-[#2B8C82]/10 shadow-sm'
                  : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50'
              }`}
            >
              <Checkbox
                checked={isChecked}
                className="data-[state=checked]:bg-[#2B8C82] data-[state=checked]:border-[#2B8C82]"
              />
              <Label className="cursor-pointer font-medium text-gray-700">
                {getText(option.label, language, defaultLanguage, translatedTexts)}
              </Label>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Scale Renderer
export function ScaleQuestionRenderer({ question, value, onChange, language, defaultLanguage, translatedTexts }: QuestionRendererProps) {
  const min = question.minValue || 1;
  const max = question.maxValue || 10;

  return (
    <div className="space-y-3">
      <Label className="text-base font-medium text-gray-700">
        {getText(question.label, language, defaultLanguage, translatedTexts)}
        {question.required && <span className="text-red-500 ml-1">*</span>}
      </Label>
      {question.description && (
        <p className="text-sm text-gray-500 -mt-1">
          {getText(question.description, language, defaultLanguage, translatedTexts)}
        </p>
      )}
      <div className="flex items-center gap-4">
        <span className="text-sm text-gray-500">
          {getText(question.minLabel, language, defaultLanguage, translatedTexts) || min}
        </span>
        <input
          type="range"
          min={min}
          max={max}
          value={value || min}
          onChange={(e) => onChange(parseInt(e.target.value))}
          className="flex-1 h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-[#2B8C82]"
        />
        <span className="text-sm text-gray-500">
          {getText(question.maxLabel, language, defaultLanguage, translatedTexts) || max}
        </span>
      </div>
      <div className="text-center text-lg font-semibold text-[#2B8C82]">
        {value || min}
      </div>
    </div>
  );
}

// Simple SVG Body Outline Component
function BodyOutlineSVG({ view, selectedParts }: { view: 'front' | 'back'; selectedParts: Record<string, string> }) {
  const hasSelection = Object.keys(selectedParts).length > 0;

  // Simple body outline SVG
  if (view === 'front') {
    return (
      <svg viewBox="0 0 200 400" className="w-full h-auto max-h-[300px]">
        {/* Head */}
        <ellipse cx="100" cy="35" rx="25" ry="30" fill={selectedParts['Head'] ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
        {/* Neck */}
        <rect x="90" y="60" width="20" height="20" fill={selectedParts['Neck'] ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
        {/* Torso */}
        <path d="M60 80 L140 80 L150 180 L50 180 Z" fill={selectedParts['Chest'] || selectedParts['Abs'] ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
        {/* Left Arm */}
        <path d="M60 80 L40 85 L25 160 L35 165 L55 100 L60 100" fill={selectedParts['Shoulder'] === 'Left' || selectedParts['Arm, other location'] === 'Left' ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
        {/* Right Arm */}
        <path d="M140 80 L160 85 L175 160 L165 165 L145 100 L140 100" fill={selectedParts['Shoulder'] === 'Right' || selectedParts['Arm, other location'] === 'Right' ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
        {/* Left Hand */}
        <ellipse cx="25" cy="175" rx="12" ry="18" fill={selectedParts['Hand'] === 'Left' || selectedParts['Wrist'] === 'Left' ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
        {/* Right Hand */}
        <ellipse cx="175" cy="175" rx="12" ry="18" fill={selectedParts['Hand'] === 'Right' || selectedParts['Wrist'] === 'Right' ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
        {/* Left Leg */}
        <path d="M50 180 L60 180 L70 320 L45 320 Z" fill={selectedParts['Upper Leg'] === 'Left' || selectedParts['Knee'] === 'Left' ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
        {/* Right Leg */}
        <path d="M140 180 L150 180 L155 320 L130 320 Z" fill={selectedParts['Upper Leg'] === 'Right' || selectedParts['Knee'] === 'Right' ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
        {/* Left Foot */}
        <ellipse cx="57" cy="335" rx="18" ry="12" fill={selectedParts['Foot'] === 'Left' || selectedParts['Ankle'] === 'Left' ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
        {/* Right Foot */}
        <ellipse cx="143" cy="335" rx="18" ry="12" fill={selectedParts['Foot'] === 'Right' || selectedParts['Ankle'] === 'Right' ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />

        {/* Labels */}
        <text x="15" y="200" fontSize="10" fill="#6b7280">L</text>
        <text x="185" y="200" fontSize="10" fill="#6b7280">R</text>
      </svg>
    );
  }

  // Back view
  return (
    <svg viewBox="0 0 200 400" className="w-full h-auto max-h-[300px]">
      {/* Head */}
      <ellipse cx="100" cy="35" rx="25" ry="30" fill={selectedParts['Head'] ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
      {/* Neck */}
      <rect x="90" y="60" width="20" height="20" fill={selectedParts['Neck'] ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
      {/* Upper Back */}
      <path d="M60 80 L140 80 L145 130 L55 130 Z" fill={selectedParts['Upper Back'] ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
      {/* Middle Back */}
      <rect x="55" y="130" width="90" height="30" fill={selectedParts['Middle Back'] ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
      {/* Lower Back */}
      <path d="M55 160 L145 160 L150 180 L50 180 Z" fill={selectedParts['Lower Back'] ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
      {/* Left Arm */}
      <path d="M60 80 L40 85 L25 160 L35 165 L55 100 L60 100" fill={selectedParts['Shoulder'] === 'Left' || selectedParts['Arm, other location'] === 'Left' ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
      {/* Right Arm */}
      <path d="M140 80 L160 85 L175 160 L165 165 L145 100 L140 100" fill={selectedParts['Shoulder'] === 'Right' || selectedParts['Arm, other location'] === 'Right' ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
      {/* Left Hand */}
      <ellipse cx="25" cy="175" rx="12" ry="18" fill={selectedParts['Hand'] === 'Left' || selectedParts['Wrist'] === 'Left' ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
      {/* Right Hand */}
      <ellipse cx="175" cy="175" rx="12" ry="18" fill={selectedParts['Hand'] === 'Right' || selectedParts['Wrist'] === 'Right' ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
      {/* Hip/Gluteal */}
      <path d="M50 180 L150 180 L145 210 L55 210 Z" fill={selectedParts['Hip'] ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
      {/* Left Leg */}
      <path d="M55 210 L75 210 L70 320 L45 320 Z" fill={selectedParts['Upper Leg'] === 'Left' || selectedParts['Knee'] === 'Left' ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
      {/* Right Leg */}
      <path d="M125 210 L145 210 L155 320 L130 320 Z" fill={selectedParts['Upper Leg'] === 'Right' || selectedParts['Knee'] === 'Right' ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
      {/* Left Foot */}
      <ellipse cx="57" cy="335" rx="18" ry="12" fill={selectedParts['Foot'] === 'Left' || selectedParts['Ankle'] === 'Left' ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />
      {/* Right Foot */}
      <ellipse cx="143" cy="335" rx="18" ry="12" fill={selectedParts['Foot'] === 'Right' || selectedParts['Ankle'] === 'Right' ? '#2B8C82' : '#e5e7eb'} stroke="#9ca3af" strokeWidth="1.5" />

      {/* Labels */}
      <text x="15" y="200" fontSize="10" fill="#6b7280">L</text>
      <text x="185" y="200" fontSize="10" fill="#6b7280">R</text>
    </svg>
  );
}

// Body Selector Renderer with Visual Body Diagram
export function BodySelectorQuestionRenderer({ question, value, onChange, language, defaultLanguage, translatedTexts }: QuestionRendererProps) {
  const bodyParts = question.bodyParts || [];
  const locations = question.locations || [];
  const selectedParts: Record<string, string> = typeof value === 'object' && value !== null ? value : {};
  const [activeView, setActiveView] = useState<'front' | 'back'>('front');

  const handleSelection = (bodyPart: string, location: string) => {
    const newValue = { ...selectedParts };
    if (newValue[bodyPart] === location) {
      delete newValue[bodyPart];
    } else {
      newValue[bodyPart] = location;
    }
    onChange(newValue);
  };

  return (
    <div className="space-y-4">
      <Label className="text-base font-medium text-gray-700">
        {getText(question.label, language, defaultLanguage, translatedTexts)}
        {question.required && <span className="text-red-500 ml-1">*</span>}
      </Label>
      {question.description && (
        <p className="text-sm text-gray-500 -mt-1">
          {getText(question.description, language, defaultLanguage, translatedTexts)}
        </p>
      )}

      {/* Body Diagram */}
      <div className="flex flex-col items-center mb-4">
        {/* View Toggle */}
        <div className="flex gap-2 mb-3">
          <button
            type="button"
            onClick={() => setActiveView('front')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              activeView === 'front'
                ? 'bg-[#2B8C82] text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            Front
          </button>
          <button
            type="button"
            onClick={() => setActiveView('back')}
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              activeView === 'back'
                ? 'bg-[#2B8C82] text-white'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
            }`}
          >
            Back
          </button>
        </div>

        {/* Body SVG */}
        <div className="w-full max-w-[200px] mx-auto bg-white rounded-xl p-4 border border-gray-200">
          <BodyOutlineSVG view={activeView} selectedParts={selectedParts} />
        </div>

        {/* Selected parts summary */}
        {Object.keys(selectedParts).length > 0 && (
          <div className="mt-3 text-center">
            <p className="text-sm text-gray-500">Selected areas:</p>
            <div className="flex flex-wrap justify-center gap-2 mt-1">
              {Object.entries(selectedParts).map(([part, loc]) => (
                <span
                  key={part}
                  className="px-2 py-1 bg-[#2B8C82]/10 text-[#2B8C82] rounded-full text-xs font-medium"
                >
                  {part} ({loc})
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Selection Grid */}
      <div className="overflow-x-auto border-t pt-4">
        <p className="text-sm text-gray-600 mb-3 font-medium">Tap to select pain location:</p>
        <table className="w-full border-collapse">
          <thead>
            <tr>
              <th className="text-left py-3 px-3 text-sm font-semibold text-gray-600 border-b-2 border-gray-200"></th>
              {locations.map((loc) => (
                <th key={loc} className="text-center py-3 px-2 text-sm font-semibold border-b-2 border-gray-200" style={{ color: '#1A365D' }}>
                  {loc}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {bodyParts.map((part, idx) => (
              <tr key={part} className={idx % 2 === 0 ? 'bg-gray-50/50' : ''}>
                <td className="py-4 px-3 text-sm font-semibold text-gray-800 border-b border-gray-100">
                  {part}
                </td>
                {locations.map((loc) => (
                  <td key={loc} className="text-center py-4 px-2 border-b border-gray-100">
                    <button
                      type="button"
                      onClick={() => handleSelection(part, loc)}
                      className={`w-7 h-7 rounded-full border-2 transition-all mx-auto flex items-center justify-center ${
                        selectedParts[part] === loc
                          ? 'border-[#2B8C82] bg-[#2B8C82]'
                          : 'border-gray-300 hover:border-[#2B8C82]/50'
                      }`}
                    >
                      {selectedParts[part] === loc && (
                        <div className="w-2.5 h-2.5 rounded-full bg-white" />
                      )}
                    </button>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// Main Question Renderer - routes to correct renderer based on type
export function QuestionRenderer(props: QuestionRendererProps) {
  const { question } = props;

  switch (question.type) {
    case 'text':
      return <TextQuestionRenderer {...props} />;
    case 'textarea':
      return <TextareaQuestionRenderer {...props} />;
    case 'date':
      return <DateQuestionRenderer {...props} />;
    case 'number':
      return <NumberQuestionRenderer {...props} />;
    case 'radio':
      return <RadioQuestionRenderer {...props} />;
    case 'checkbox':
      return <CheckboxQuestionRenderer {...props} />;
    case 'scale':
      return <ScaleQuestionRenderer {...props} />;
    case 'body_selector':
      return <BodySelectorQuestionRenderer {...props} />;
    default:
      return (
        <div className="p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
          <p className="text-yellow-700">Unknown question type: {question.type}</p>
        </div>
      );
  }
}

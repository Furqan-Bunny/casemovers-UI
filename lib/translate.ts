/**
 * Translation utility using free translation API
 * Uses MyMemory Translation API (free, no API key required for limited usage)
 */

// Cache for translations to avoid repeated API calls
const translationCache: Map<string, string> = new Map();

/**
 * Generate cache key for a translation
 */
function getCacheKey(text: string, from: string, to: string): string {
  return `${from}:${to}:${text}`;
}

/**
 * Translate a single text string
 */
export async function translateText(
  text: string,
  fromLang: string = 'en',
  toLang: string
): Promise<string> {
  // Return original if same language or empty
  if (fromLang === toLang || !text?.trim()) {
    return text;
  }

  // Check cache first
  const cacheKey = getCacheKey(text, fromLang, toLang);
  if (translationCache.has(cacheKey)) {
    return translationCache.get(cacheKey)!;
  }

  try {
    // Use MyMemory API (free, 5000 chars/day without API key)
    const encodedText = encodeURIComponent(text);
    const response = await fetch(
      `https://api.mymemory.translated.net/get?q=${encodedText}&langpair=${fromLang}|${toLang}`
    );

    if (!response.ok) {
      console.error('Translation API error:', response.status);
      return text;
    }

    const data = await response.json();

    if (data.responseStatus === 200 && data.responseData?.translatedText) {
      const translated = data.responseData.translatedText;
      // Cache the result
      translationCache.set(cacheKey, translated);
      return translated;
    }

    return text;
  } catch (error) {
    console.error('Translation error:', error);
    return text;
  }
}

/**
 * Translate multiple texts in batch
 */
export async function translateBatch(
  texts: string[],
  fromLang: string = 'en',
  toLang: string
): Promise<string[]> {
  if (fromLang === toLang) {
    return texts;
  }

  // Translate each text (with some parallelization but not too aggressive)
  const results: string[] = [];
  const batchSize = 5;

  for (let i = 0; i < texts.length; i += batchSize) {
    const batch = texts.slice(i, i + batchSize);
    const batchResults = await Promise.all(
      batch.map(text => translateText(text, fromLang, toLang))
    );
    results.push(...batchResults);
  }

  return results;
}

/**
 * Translate a TranslatableText object (add new language translation)
 */
export async function translateTranslatableText(
  text: { [key: string]: string },
  fromLang: string,
  toLang: string
): Promise<string> {
  // If translation already exists, return it
  if (text[toLang]) {
    return text[toLang];
  }

  // Get source text
  const sourceText = text[fromLang] || text['en'] || Object.values(text)[0];
  if (!sourceText) {
    return '';
  }

  // Translate
  return translateText(sourceText, fromLang, toLang);
}

/**
 * Clear translation cache
 */
export function clearTranslationCache(): void {
  translationCache.clear();
}

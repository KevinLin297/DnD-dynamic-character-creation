export function parseGeminiJson(responseText) {
    if (typeof responseText !== 'string' || responseText.trim() === '') {
        throw new Error('Gemini returned an empty response.');
    }

    const cleanedText = responseText.trim()
        .replace(/^```json/i, '')
        .replace(/^```/, '')
        .replace(/```$/, '')
        .trim();

    const parsed = JSON.parse(cleanedText);
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Gemini response must be a JSON object.');
    }

    return parsed;
}

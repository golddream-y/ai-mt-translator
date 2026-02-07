declare module "detect-language" {
  interface DetectLanguageResult {
    language: string;
    confidence: number;
  }

  function detectLanguage(text: string): Promise<DetectLanguageResult>;
  export default detectLanguage;
}

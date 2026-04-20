import axios from 'axios';

export interface OcrResult {
  success: boolean;
  text: string;
  confidence: number;
  error?: string;
}

export class OcrService {
  private _initialized = false;

  async initialize(): Promise<void> {
    this._initialized = true;
    console.log('OCR service initialized');
  }

  async recognizeText(imageData: string): Promise<OcrResult> {
    await this.initialize();

    try {
      return await this._recognizeWithOcrSpace(imageData);
    } catch (error) {
      return {
        success: false,
        text: '',
        confidence: 0,
        error: error instanceof Error ? error.message : 'OCR failed'
      };
    }
  }

  private async _recognizeWithOcrSpace(imageData: string): Promise<OcrResult> {
    try {
      const base64Data = imageData.startsWith('data:') 
        ? imageData.split(',')[1] 
        : imageData;

      const response = await axios.post(
        'https://api.ocr.space/parse/image',
        {
          base64Image: `data:image/png;base64,${base64Data}`,
          language: 'eng',
          isOverlayRequired: false
        },
        {
          headers: {
            'apikey': 'helloworld'
          },
          timeout: 30000
        }
      );

      if (response.data?.IsErroredOnProcessing) {
        return {
          success: false,
          text: '',
          confidence: 0,
          error: response.data.ErrorMessage?.[0] || 'OCR processing error'
        };
      }

      if (response.data?.ParsedResults?.[0]?.ParsedText) {
        const parsedText = response.data.ParsedResults[0].ParsedText;
        const confidence = response.data.ParsedResults[0]?.Confidence || 0;
        
        return {
          success: true,
          text: parsedText.trim(),
          confidence: confidence,
          error: undefined
        };
      }

      return {
        success: false,
        text: '',
        confidence: 0,
        error: 'No text found in image'
      };
    } catch (error) {
      if (axios.isAxiosError(error)) {
        if (error.response?.status === 403) {
          return {
            success: false,
            text: '',
            confidence: 0,
            error: 'OCR API rate limit exceeded. Please try again later.'
          };
        }
        return {
          success: false,
          text: '',
          confidence: 0,
          error: `OCR API error: ${error.message}`
        };
      }
      
      return {
        success: false,
        text: '',
        confidence: 0,
        error: error instanceof Error ? error.message : 'OCR failed'
      };
    }
  }

  async terminate(): Promise<void> {
    this._initialized = false;
    console.log('OCR service terminated');
  }
}

export const ocrService = new OcrService();

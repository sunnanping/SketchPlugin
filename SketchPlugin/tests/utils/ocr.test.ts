import { ocrService } from '../../src/utils/ocr';
import axios from 'axios';

// 模拟 axios
jest.mock('axios');
const mockAxios = axios as jest.Mocked<typeof axios>;

describe('OCR Service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('recognizeText', () => {
    it('should recognize text from image successfully', async () => {
      // Mock successful response
      mockAxios.post.mockResolvedValue({
        data: {
          IsErroredOnProcessing: false,
          ParsedResults: [
            {
              ParsedText: 'Test text from image',
              Confidence: 90
            }
          ]
        }
      });

      const imageData = 'data:image/png;base64,test-image';
      const result = await ocrService.recognizeText(imageData);

      expect(result.success).toBe(true);
      expect(result.text).toBe('Test text from image');
      expect(mockAxios.post).toHaveBeenCalledWith(
        'https://api.ocr.space/parse/image',
        expect.objectContaining({
          base64Image: expect.stringContaining('data:image/png;base64,'),
          language: 'eng',
          isOverlayRequired: false
        }),
        expect.objectContaining({
          headers: expect.objectContaining({
            'apikey': 'helloworld'
          }),
          timeout: 30000
        })
      );
    });

    it('should handle API failure', async () => {
      // Mock failed response
      mockAxios.post.mockRejectedValue(new Error('Internal Server Error'));

      const imageData = 'data:image/png;base64,test-image';
      const result = await ocrService.recognizeText(imageData);

      expect(result.success).toBe(false);
      expect(result.text).toBe('');
      expect(result.error).toBe('Internal Server Error');
    });

    it('should handle network error', async () => {
      // Mock network error
      mockAxios.post.mockRejectedValue(new Error('Network error'));

      const imageData = 'data:image/png;base64,test-image';
      const result = await ocrService.recognizeText(imageData);

      expect(result.success).toBe(false);
      expect(result.text).toBe('');
      expect(result.error).toBe('Network error');
    });

    it('should handle empty response', async () => {
      // Mock response with empty ParsedResults
      mockAxios.post.mockResolvedValue({
        data: {
          IsErroredOnProcessing: false,
          ParsedResults: []
        }
      });

      const imageData = 'data:image/png;base64,test-image';
      const result = await ocrService.recognizeText(imageData);

      expect(result.success).toBe(false);
      expect(result.text).toBe('');
      expect(result.error).toBe('No text found in image');
    });
  });
});

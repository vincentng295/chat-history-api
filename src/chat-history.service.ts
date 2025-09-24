import { Injectable, ServiceUnavailableException } from '@nestjs/common'; // Thêm ServiceUnavailableException
import { HttpService } from '@nestjs/axios';
import { ConfigService } from '@nestjs/config';
import { map } from 'rxjs/operators';

@Injectable()
export class ChatHistoryService {
  private readonly N8N_WEBHOOK_URL: string | undefined;

  constructor(
    private httpService: HttpService,
    private configService: ConfigService,
  ) {
    this.N8N_WEBHOOK_URL = this.configService.get<string>('N8N_WEBHOOK_URL');
    if (!this.N8N_WEBHOOK_URL) {
      // Nếu URL không tồn tại, có thể log hoặc throw lỗi ngay khi khởi tạo
      throw new ServiceUnavailableException('N8N_WEBHOOK_URL is not defined in environment variables');
    }
  }

  getChatHistory() {
    // Kiểm tra lại một lần nữa trước khi gọi HTTP nếu cần, hoặc dựa vào constructor đã throw lỗi
    if (!this.N8N_WEBHOOK_URL) {
      throw new ServiceUnavailableException('N8N_WEBHOOK_URL configuration is missing');
    }
    return this.httpService.get(this.N8N_WEBHOOK_URL).pipe(
      map(response => response.data.data)
    );
  }
}
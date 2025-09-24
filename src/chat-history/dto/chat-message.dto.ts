    import { ApiProperty } from '@nestjs/swagger'; // Import ApiProperty

    export class ChatMessageDto {
      @ApiProperty({ description: 'ID của tin nhắn' })
      id: number;

      @ApiProperty({ description: 'ID của người dùng' })
      userId: string;

      @ApiProperty({ description: 'ID của bot' })
      botId: string;

      @ApiProperty({ description: 'Thời gian gửi tin nhắn (ISO 8601)' })
      time: string;

      @ApiProperty({ description: 'Nội dung tin nhắn của người dùng' })
      user_content: string;

      @ApiProperty({ description: 'Nội dung phản hồi của bot' })
      bot_content: string;
    }

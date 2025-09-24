import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { ChatHistoryController } from './chat-history.controller';
import { ChatHistoryService } from '../chat-history.service';

@Module({
  imports: [ConfigModule, HttpModule.register({})], // HttpModule cần được register nếu không có global config
  controllers: [ChatHistoryController],
  providers: [ChatHistoryService],
  exports: [ChatHistoryService] // Export nếu các module khác cần dùng service này
})
export class ChatHistoryModule {}
    

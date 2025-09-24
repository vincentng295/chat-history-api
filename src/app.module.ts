import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ChatHistoryController } from './chat-history/chat-history.controller'; // Import controller
import { ChatHistoryService } from './chat-history.service'; // Import service

@Module({
  imports: [ConfigModule.forRoot(), HttpModule],
  controllers: [AppController, ChatHistoryController], // Thêm controller vào đây
  providers: [AppService, ChatHistoryService], // Thêm service vào đây
})
export class AppModule {}

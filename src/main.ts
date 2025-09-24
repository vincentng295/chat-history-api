import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger'; // Import thêm

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  app.useGlobalPipes(new ValidationPipe({ transform: true }));

  // Cấu hình Swagger
  const config = new DocumentBuilder()
    .setTitle('Chat History API')
    .setDescription('API để lấy và thống kê lịch sử chat từ N8N webhook')
    .setVersion('1.0')
    .addTag('chat-history')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api-doc', app, document); // 'api-doc' là đường dẫn để truy cập Swagger UI

  await app.listen(3000);
}
bootstrap();
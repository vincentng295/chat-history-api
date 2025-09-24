import {
  Controller,
  Get,
  Query,
  Param,
  ServiceUnavailableException,
  NotFoundException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { ChatHistoryService } from '../chat-history.service';
import { GetMessagesDto } from './dto/get-messages.dto';
import { GetMessageCountsDto } from './dto/get-message-counts.dto';
import { map, catchError } from 'rxjs/operators';
import { ChatMessageDto } from './dto/chat-message.dto';
import { ApiTags, ApiOperation, ApiQuery, ApiParam, ApiResponse } from '@nestjs/swagger';
import { throwError } from 'rxjs';

@ApiTags('Chat History')
@Controller('chat-history')
export class ChatHistoryController {
  constructor(private chatHistoryService: ChatHistoryService) {}

  // Hàm hỗ trợ tạo response lỗi theo định dạng mong muốn
  private createErrorResponse(
    message: string,
    errors: string[] = [],
    statusCode: HttpStatus = HttpStatus.INTERNAL_SERVER_ERROR,
  ) {
    return {
      success: false,
      message,
      data: [],
      errors: errors.length > 0 ? errors : [message],
      meta: { statusCode },
    };
  }

  // 1. API Thống kê tổng quan
  @Get('statistics')
  @ApiOperation({ summary: 'Lấy các chỉ số thống kê tổng quan lịch sử chat' })
  @ApiResponse({ status: 200, description: 'Trả về dữ liệu thống kê tổng quan.' })
  @ApiResponse({ status: 503, description: 'Dịch vụ N8N không khả dụng hoặc lỗi cấu hình URL.' })
  @ApiResponse({ status: 500, description: 'Lỗi server nội bộ.' })
  getStatistics() {
    return this.chatHistoryService.getChatHistory().pipe(
      map((data: ChatMessageDto[]) => {
        const totalMessages = data.length;
        const uniqueUsers = new Set(data.map(item => item.userId)).size; // Dùng item.userid
        const uniqueBots = new Set(data.map(item => item.botId)).size;     // Dùng item.botid

        const messageCountsLast7Days = {};
        const today = new Date();
        for (let i = 0; i < 7; i++) {
          const d = new Date(today);
          d.setDate(today.getDate() - i);
          const dateString = d.toISOString().split('T')[0];
          messageCountsLast7Days[dateString] = 0;
        }

        data.forEach(item => {
          const itemDate = new Date(item.time); // Dùng item.time
          if (!isNaN(itemDate.getTime())) {
            const dateString = itemDate.toISOString().split('T')[0];
            if (messageCountsLast7Days[dateString] !== undefined) {
              messageCountsLast7Days[dateString]++;
            }
          }
        });

        const messageCounts = Object.keys(messageCountsLast7Days).map(date => ({ date, count: messageCountsLast7Days[date] }));

        return {
          success: true,
          message: 'Request processed successfully',
          data: {
            totalMessages,
            totalUsers: uniqueUsers,
            totalActiveBots: uniqueBots,
            messageCountsLast7Days: messageCounts.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
          },
          errors: [],
          meta: {},
        };
      }),
      catchError(error => {
        console.error('Error in getStatistics:', error);
        let status = HttpStatus.INTERNAL_SERVER_ERROR;
        let errorMessage = 'Lỗi không mong muốn khi lấy thống kê.';
        let errors: string[] = [];

        if (error instanceof ServiceUnavailableException) {
          status = HttpStatus.SERVICE_UNAVAILABLE;
          errorMessage = error.message;
          errors.push(error.message);
        } else if (error instanceof HttpException) {
          status = error.getStatus();
          errorMessage = error.message;
          errors.push(error.message);
        } else if (error.response && error.response.status) { // Lỗi từ Axios (gọi N8N)
          status = error.response.status;
          errorMessage = error.response.data.message || error.message;
          if (error.response.data.errors) {
            errors = error.response.data.errors;
          } else {
            errors.push(errorMessage);
          }
        } else if (error instanceof Error) {
          errorMessage = error.message;
          errors.push(error.message);
        }

        const errorResponse = this.createErrorResponse(errorMessage, errors, status);
        return throwError(() => new HttpException(errorResponse, status));
      }),
    );
  }

  // 2. API Lịch sử tin nhắn theo người dùng
  @Get('users/:userId/messages')
  @ApiOperation({ summary: 'Lấy danh sách tin nhắn theo người dùng' })
  @ApiParam({ name: 'userId', description: 'ID của người dùng', type: String })
  @ApiQuery({ name: 'startDate', required: false, type: String, description: 'Ngày bắt đầu (YYYY-MM-DD)' })
  @ApiQuery({ name: 'endDate', required: false, type: String, description: 'Ngày kết thúc (YYYY-MM-DD)' })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Số lượng tin nhắn tối đa', example: 10 })
  @ApiQuery({ name: 'offset', required: false, type: Number, description: 'Vị trí bắt đầu lấy', example: 0 })
  @ApiResponse({ status: 200, description: 'Trả về danh sách tin nhắn của người dùng.' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy người dùng hoặc tin nhắn.' })
  @ApiResponse({ status: 503, description: 'Dịch vụ N8N không khả dụng hoặc lỗi cấu hình URL.' })
  @ApiResponse({ status: 500, description: 'Lỗi server nội bộ.' })
  getMessagesByUser(
    @Param('userid') userId: string, // Lấy userId từ URL path
    @Query() query: GetMessagesDto,
  ) {
    return this.chatHistoryService.getChatHistory().pipe(
        map((data: ChatMessageDto[]) => {
            const { startDate, endDate, limit, offset } = query;
            let filteredData = data.filter(item => item.userId === userId); // Dùng item.userid

            // Nếu không tìm thấy người dùng nào trong data từ N8N
            if (filteredData.length === 0) {
              throw new NotFoundException(`Không tìm thấy người dùng với ID "${userId}" hoặc người dùng này không có tin nhắn.`);
            }

            const filterStartDate = startDate ? new Date(startDate) : null;
            const filterEndDate = endDate ? new Date(endDate + 'T23:59:59.999Z') : null;

            if (filterStartDate) {
                filteredData = filteredData.filter(item => {
                    const itemDate = new Date(item.time); // Dùng item.time
                    return !isNaN(itemDate.getTime()) && itemDate >= filterStartDate;
                });
            }
            if (filterEndDate) {
                filteredData = filteredData.filter(item => {
                    const itemDate = new Date(item.time); // Dùng item.time
                    return !isNaN(itemDate.getTime()) && itemDate <= filterEndDate;
                });
            }

            const safeOffset = typeof offset === 'number' ? offset : 0;
            const safeLimit = typeof limit === 'number' ? limit : 20;
            const paginatedData = filteredData.slice(safeOffset, safeOffset + safeLimit);

            return {
                success: true,
                message: 'Request processed successfully',
                data: paginatedData,
                errors: [],
                meta: {},
            };
        }),
        catchError(error => {
            console.error('Error in getMessagesByUser:', error);
            let status = HttpStatus.INTERNAL_SERVER_ERROR;
            let errorMessage = `Lỗi không mong muốn khi lấy tin nhắn cho người dùng ${userId}.`;
            let errors: string[] = [];

            if (error instanceof NotFoundException) {
                status = HttpStatus.NOT_FOUND;
                errorMessage = error.message;
                errors.push(error.message);
            } else if (error instanceof ServiceUnavailableException) {
                status = HttpStatus.SERVICE_UNAVAILABLE;
                errorMessage = error.message;
                errors.push(error.message);
            } else if (error instanceof HttpException) {
                status = error.getStatus();
                errorMessage = error.message;
                errors.push(error.message);
            } else if (error.response && error.response.status) {
                status = error.response.status;
                errorMessage = error.response.data.message || error.message;
                if (error.response.data.errors) {
                    errors = error.response.data.errors;
                } else {
                    errors.push(errorMessage);
                }
            } else if (error instanceof Error) {
                errorMessage = error.message;
                errors.push(error.message);
            }

            const errorResponse = this.createErrorResponse(errorMessage, errors, status);
            return throwError(() => new HttpException(errorResponse, status));
        }),
    );
  }

  // 3. API Lịch sử tin nhắn theo bot
  @Get('bots/:botId/messages')
  @ApiOperation({ summary: 'Lấy danh sách tin nhắn theo bot' })
  @ApiParam({ name: 'botId', description: 'ID của bot', type: String })
  @ApiQuery({ name: 'startDate', required: false, type: String, description: 'Ngày bắt đầu (YYYY-MM-DD)' })
  @ApiQuery({ name: 'endDate', required: false, type: String, description: 'Ngày kết thúc (YYYY-MM-DD)' })
  @ApiQuery({ name: 'limit', required: false, type: Number, description: 'Số lượng tin nhắn tối đa', example: 10 })
  @ApiQuery({ name: 'offset', required: false, type: Number, description: 'Vị trí bắt đầu lấy', example: 0 })
  @ApiResponse({ status: 200, description: 'Trả về danh sách tin nhắn của bot.' })
  @ApiResponse({ status: 404, description: 'Không tìm thấy bot hoặc tin nhắn.' })
  @ApiResponse({ status: 503, description: 'Dịch vụ N8N không khả dụng hoặc lỗi cấu hình URL.' })
  @ApiResponse({ status: 500, description: 'Lỗi server nội bộ.' })
  getMessagesByBot(
    @Param('botid') botId: string, // Lấy botId từ URL path
    @Query() query: GetMessagesDto,
  ) {
    return this.chatHistoryService.getChatHistory().pipe(
        map((data: ChatMessageDto[]) => {
            const { startDate, endDate, limit, offset } = query;
            let filteredData = data.filter(item => item.botId === botId); // Dùng item.botid

            // Nếu không tìm thấy bot nào trong data từ N8N
            if (filteredData.length === 0) {
              throw new NotFoundException(`Không tìm thấy bot với ID "${botId}" hoặc bot này không có tin nhắn.`);
            }

            const filterStartDate = startDate ? new Date(startDate) : null;
            const filterEndDate = endDate ? new Date(endDate + 'T23:59:59.999Z') : null;

            if (filterStartDate) {
                filteredData = filteredData.filter(item => {
                    const itemDate = new Date(item.time); // Dùng item.time
                    return !isNaN(itemDate.getTime()) && itemDate >= filterStartDate;
                });
            }
            if (filterEndDate) {
                filteredData = filteredData.filter(item => {
                    const itemDate = new Date(item.time); // Dùng item.time
                    return !isNaN(itemDate.getTime()) && itemDate <= filterEndDate;
                });
            }

            const safeOffset = typeof offset === 'number' ? offset : 0;
            const safeLimit = typeof limit === 'number' ? limit : 20;
            const paginatedData = filteredData.slice(safeOffset, safeOffset + safeLimit);

            return {
                success: true,
                message: 'Request processed successfully',
                data: paginatedData,
                errors: [],
                meta: {},
            };
        }),
        catchError(error => {
            console.error('Error in getMessagesByBot:', error);
            let status = HttpStatus.INTERNAL_SERVER_ERROR;
            let errorMessage = `Lỗi không mong muốn khi lấy tin nhắn cho bot ${botId}.`;
            let errors: string[] = [];

            if (error instanceof NotFoundException) {
                status = HttpStatus.NOT_FOUND;
                errorMessage = error.message;
                errors.push(error.message);
            } else if (error instanceof ServiceUnavailableException) {
                status = HttpStatus.SERVICE_UNAVAILABLE;
                errorMessage = error.message;
                errors.push(error.message);
            } else if (error instanceof HttpException) {
                status = error.getStatus();
                errorMessage = error.message;
                errors.push(error.message);
            } else if (error.response && error.response.status) {
                status = error.response.status;
                errorMessage = error.response.data.message || error.message;
                if (error.response.data.errors) {
                    errors = error.response.data.errors;
                } else {
                    errors.push(errorMessage);
                }
            } else if (error instanceof Error) {
                errorMessage = error.message;
                errors.push(error.message);
            }

            const errorResponse = this.createErrorResponse(errorMessage, errors, status);
            return throwError(() => new HttpException(errorResponse, status));
        }),
    );
  }

  // 4. API Số lượng tin nhắn theo thời gian (Daily/Monthly)
  @Get('message-counts')
  @ApiOperation({ summary: 'Đếm số lượng tin nhắn theo khoảng thời gian (ngày/tháng)' })
  @ApiQuery({ name: 'interval', required: true, enum: ['daily', 'monthly'], description: 'Khoảng thời gian (daily hoặc monthly)' })
  @ApiQuery({ name: 'startDate', required: false, type: String, description: 'Ngày bắt đầu (YYYY-MM-DD)' })
  @ApiQuery({ name: 'endDate', required: false, type: String, description: 'Ngày kết thúc (YYYY-MM-DD)' })
  @ApiResponse({ status: 200, description: 'Trả về số lượng tin nhắn theo khoảng thời gian.' })
  @ApiResponse({ status: 503, description: 'Dịch vụ N8N không khả dụng hoặc lỗi cấu hình URL.' })
  @ApiResponse({ status: 500, description: 'Lỗi server nội bộ.' })
  getMessageCounts(
    @Query() query: GetMessageCountsDto,
  ) {
    return this.chatHistoryService.getChatHistory().pipe(
        map((data: ChatMessageDto[]) => {
            const { interval, startDate, endDate } = query;

            const counts = {};
            const filterStartDate = startDate ? new Date(startDate) : null;
            const filterEndDate = endDate ? new Date(endDate + 'T23:59:59.999Z') : null;

            data.forEach(item => {
                const itemDate = new Date(item.time); // Dùng item.time
                if (!isNaN(itemDate.getTime())) {
                    if ( (filterStartDate && itemDate < filterStartDate) || (filterEndDate && itemDate > filterEndDate) ) {
                        return;
                    }

                    let periodKey: string;
                    if (interval === 'daily') {
                        periodKey = itemDate.toISOString().split('T')[0];
                    } else { // monthly
                        periodKey = itemDate.toISOString().substring(0, 7);
                    }
                    counts[periodKey] = (counts[periodKey] || 0) + 1;
                }
            });

            const result = Object.keys(counts).map(period => ({ period, count: counts[period] }));
            result.sort((a, b) => a.period.localeCompare(b.period));

            return {
                success: true,
                message: 'Request processed successfully',
                data: result,
                errors: [],
                meta: {},
            };
        }),
        catchError(error => {
            console.error('Error in getMessageCounts:', error);
            let status = HttpStatus.INTERNAL_SERVER_ERROR;
            let errorMessage = 'Lỗi không mong muốn khi lấy số lượng tin nhắn.';
            let errors: string[] = [];

            if (error instanceof ServiceUnavailableException) {
                status = HttpStatus.SERVICE_UNAVAILABLE;
                errorMessage = error.message;
                errors.push(error.message);
            } else if (error instanceof HttpException) {
                status = error.getStatus();
                errorMessage = error.message;
                errors.push(error.message);
            } else if (error.response && error.response.status) {
                status = error.response.status;
                errorMessage = error.response.data.message || error.message;
                if (error.response.data.errors) {
                    errors = error.response.data.errors;
                } else {
                    errors.push(errorMessage);
                }
            } else if (error instanceof Error) {
                errorMessage = error.message;
                errors.push(error.message);
            }

            const errorResponse = this.createErrorResponse(errorMessage, errors, status);
            return throwError(() => new HttpException(errorResponse, status));
        }),
    );
  }
}
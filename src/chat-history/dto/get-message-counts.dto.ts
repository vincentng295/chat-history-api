import { IsOptional, IsString, IsIn } from 'class-validator';

export class GetMessageCountsDto {
  @IsIn(['daily', 'monthly']) // Bắt buộc phải là 'daily' hoặc 'monthly'
  interval: 'daily' | 'monthly';

  @IsOptional()
  @IsString()
  startDate?: string; // Định dạng YYYY-MM-DD

  @IsOptional()
  @IsString()
  endDate?: string; // Định dạng YYYY-MM-DD
}

import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsEnum, IsInt, IsNumber, IsOptional, Matches, Max, Min } from 'class-validator';
import { ConnectorType } from '../../generated/prisma/enums';
import { BUSINESS_RULES } from '../../common/business-rules';

export class CreateChargerDto {
  @ApiProperty({ example: 'BLR-005-C1' })
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{3}-\d{3}-C\d{1,2}$/, { message: 'Charger ID must look like BLR-005-C1' })
  code: string;

  @ApiProperty({ enum: ConnectorType })
  @IsEnum(ConnectorType)
  connectorType: ConnectorType;

  @ApiProperty({ example: 60 })
  @IsNumber({}, { message: 'Power rating (kW) is required' })
  powerKw: number;

  @ApiProperty({ example: 1 })
  @IsInt()
  stationId: number;

  @ApiPropertyOptional({ example: 18, description: 'Price per kWh. Needed for the first charger of this type at the station' })
  @IsOptional()
  @IsNumber({}, { message: 'Price per kWh must be a number' })
  @Min(1, { message: 'Price per kWh must be between ₹1 and ₹100' })
  @Max(BUSINESS_RULES.MAX_PRICE_PER_KWH, { message: 'Price per kWh must be between ₹1 and ₹100' })
  pricePerKwh?: number;

  @ApiPropertyOptional({ example: 22, description: 'Peak-hour price per kWh. Needed together with pricePerKwh' })
  @IsOptional()
  @IsNumber({}, { message: 'Peak price per kWh must be a number' })
  @Min(1, { message: 'Peak price per kWh must be between ₹1 and ₹100' })
  @Max(BUSINESS_RULES.MAX_PRICE_PER_KWH, { message: 'Peak price per kWh must be between ₹1 and ₹100' })
  peakPricePerKwh?: number;
}

export class ChargerActiveDto {
  @ApiProperty()
  @IsBoolean()
  isActive: boolean;
}

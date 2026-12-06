import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, Length } from 'class-validator';

export class UpdateWhatsappOrderSettingsDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  botUserId?: string;

  @ApiPropertyOptional({ writeOnly: true })
  @IsOptional()
  @IsString()
  @Length(1, 1024)
  verifyToken?: string;
}

export class WhatsappOrderSettingsDto {
  @ApiProperty()
  available!: boolean;

  @ApiProperty()
  activationRequired!: boolean;

  @ApiProperty({ type: String, format: 'uuid', nullable: true })
  botUserId!: string | null;

  @ApiProperty({ type: String, nullable: true })
  botUserName!: string | null;
}

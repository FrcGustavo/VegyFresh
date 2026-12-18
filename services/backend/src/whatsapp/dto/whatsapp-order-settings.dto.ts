import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  ValidateNested,
} from 'class-validator';

export class WhatsappSignupDto {
  @ApiProperty({ writeOnly: true })
  @IsString()
  @Length(1, 4096)
  code!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  organizationId!: string;

  @ApiProperty()
  @Matches(/^\d{1,32}$/)
  businessAccountId!: string;

  @ApiProperty()
  @Matches(/^\d{1,32}$/)
  phoneNumberId!: string;
}

export class UpdateWhatsappOrderSettingsDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  botUserId?: string;

  @ApiPropertyOptional({ type: WhatsappSignupDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => WhatsappSignupDto)
  signup?: WhatsappSignupDto;
}

export class WhatsappSignupConfigDto {
  @ApiProperty()
  appId!: string;

  @ApiProperty()
  configId!: string;

  @ApiProperty()
  apiVersion!: string;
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

  @ApiPropertyOptional({ type: WhatsappSignupConfigDto })
  signup?: WhatsappSignupConfigDto;

  @ApiPropertyOptional()
  connectedPhoneNumberId?: string;

  @ApiPropertyOptional()
  displayPhoneNumber?: string;

  @ApiPropertyOptional({ type: String, format: 'date-time' })
  tokenExpiresAt?: string;

  @ApiPropertyOptional()
  reauthorizationRequired?: boolean;
}

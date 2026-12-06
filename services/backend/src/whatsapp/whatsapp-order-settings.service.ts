import {
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import { timingSafeEqual } from 'node:crypto';
import { Repository } from 'typeorm';
import type { AuthenticatedUser } from '../auth/types/authenticated-user.type';
import config from '../config';
import { User } from '../users/entities/user.entity';
import {
  UpdateWhatsappOrderSettingsDto,
  WhatsappOrderSettingsDto,
} from './dto/whatsapp-order-settings.dto';
import { WhatsappOrderSettings } from './entities/whatsapp-order-settings.entity';

export type WhatsappOrderAssignment = Pick<
  WhatsappOrderSettings,
  'organizationId' | 'botUserId'
>;

@Injectable()
export class WhatsappOrderSettingsService {
  constructor(
    @Inject(config.KEY) private readonly appConfig: ConfigType<typeof config>,
    @InjectRepository(WhatsappOrderSettings)
    private readonly settings: Repository<WhatsappOrderSettings>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  async findAssignment(
    receivingNumberId?: string,
  ): Promise<WhatsappOrderAssignment | null> {
    const { phoneNumberId } = this.appConfig.whatsapp;
    if (!phoneNumberId || receivingNumberId !== phoneNumberId) return null;

    return (
      (await this.settings.findOneBy({ phoneNumberId })) ??
      this.legacyAssignment()
    );
  }

  async getForOrganization(
    organizationId: string,
  ): Promise<WhatsappOrderSettingsDto> {
    const { phoneNumberId } = this.appConfig.whatsapp;
    const assignment = await this.findAssignment(phoneNumberId);
    const available =
      !!phoneNumberId &&
      (!assignment || assignment.organizationId === organizationId);
    const botUserId = available ? (assignment?.botUserId ?? null) : null;
    const bot = botUserId
      ? await this.users.findOneBy({
          id: botUserId,
          organization_id: organizationId,
        })
      : null;

    return {
      available,
      activationRequired: available && !assignment,
      botUserId: bot?.id ?? null,
      botUserName: bot?.name ?? null,
    };
  }

  async save(
    user: AuthenticatedUser,
    input: UpdateWhatsappOrderSettingsDto,
  ): Promise<WhatsappOrderSettingsDto> {
    const { phoneNumberId, verifyToken } = this.appConfig.whatsapp;
    if (!phoneNumberId) {
      throw new ConflictException(
        'El servidor no tiene un número de WhatsApp configurado.',
      );
    }

    const organizationId = user.org_id;
    const existing = await this.findAssignment(phoneNumberId);
    if (existing && existing.organizationId !== organizationId) {
      throw new ConflictException(
        'El número de WhatsApp no está disponible para esta organización.',
      );
    }
    if (!existing && !this.matchesVerifyToken(input.verifyToken, verifyToken)) {
      throw new ForbiddenException(
        'El token de verificación de WhatsApp es incorrecto.',
      );
    }

    const botUserId = input.botUserId ?? user.sub;
    const bot = await this.users.findOneBy({
      id: botUserId,
      organization_id: organizationId,
    });
    if (!bot)
      throw new NotFoundException(
        'No se encontró el responsable en esta organización.',
      );

    // The conditional write prevents two organizations from claiming the same number concurrently.
    const saved = await this.settings.query<{ bot_user_id: string }[]>(
      `INSERT INTO whatsapp_order_settings (phone_number_id, organization_id, bot_user_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (phone_number_id) DO UPDATE SET bot_user_id = EXCLUDED.bot_user_id
       WHERE whatsapp_order_settings.organization_id = EXCLUDED.organization_id
       RETURNING bot_user_id`,
      [phoneNumberId, organizationId, bot.id],
    );
    if (!saved.length) {
      throw new ConflictException(
        'El número de WhatsApp no está disponible para esta organización.',
      );
    }

    return {
      available: true,
      activationRequired: false,
      botUserId: bot.id,
      botUserName: bot.name,
    };
  }

  private legacyAssignment(): WhatsappOrderAssignment | null {
    const { legacyOrganizationId, legacyBotUserId } = this.appConfig.whatsapp;
    return legacyOrganizationId && legacyBotUserId
      ? { organizationId: legacyOrganizationId, botUserId: legacyBotUserId }
      : null;
  }

  private matchesVerifyToken(received?: string, expected?: string): boolean {
    if (!received || !expected) return false;
    const receivedBytes = Buffer.from(received);
    const expectedBytes = Buffer.from(expected);
    return (
      receivedBytes.length === expectedBytes.length &&
      timingSafeEqual(receivedBytes, expectedBytes)
    );
  }
}

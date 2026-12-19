import {
  BadGatewayException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import type { ConfigType } from '@nestjs/config';
import { InjectRepository } from '@nestjs/typeorm';
import {
  IsNull,
  LessThanOrEqual,
  Not,
  QueryFailedError,
  Repository,
} from 'typeorm';
import type { AuthenticatedUser } from '../auth/types/authenticated-user.type';
import config from '../config';
import { User } from '../users/entities/user.entity';
import {
  UpdateWhatsappOrderSettingsDto,
  WhatsappOrderSettingsDto,
  WhatsappSignupConfigDto,
  WhatsappSignupDto,
} from './dto/whatsapp-order-settings.dto';
import { WhatsappOrderSettings } from './entities/whatsapp-order-settings.entity';
import {
  decryptWhatsappToken,
  encryptWhatsappToken,
  whatsappCredentialKey,
} from './whatsapp-credential';
import { WhatsappGraph, WhatsappGraphError } from './whatsapp-subscription';

const day = 86_400_000;
const renewalWindow = 14 * day;

export type WhatsappOrderAssignment = Pick<
  WhatsappOrderSettings,
  | 'phoneNumberId'
  | 'organizationId'
  | 'botUserId'
  | 'encryptedToken'
  | 'reauthorizationRequired'
>;

@Injectable()
export class WhatsappOrderSettingsService
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(WhatsappOrderSettingsService.name);
  private renewalTimer?: NodeJS.Timeout;

  constructor(
    @Inject(config.KEY) private readonly appConfig: ConfigType<typeof config>,
    @InjectRepository(WhatsappOrderSettings)
    private readonly settings: Repository<WhatsappOrderSettings>,
    @InjectRepository(User) private readonly users: Repository<User>,
  ) {}

  onApplicationBootstrap() {
    const signup = this.signupConfig();
    const key = whatsappCredentialKey(this.appConfig.whatsapp.encryptionKey);
    if (!signup || !key) return;

    const graph = this.graph(signup);
    const schedule = (delay: number) => {
      this.renewalTimer = setTimeout(() => {
        void this.renewExpiringTokens(graph, key)
          .catch(() => this.logger.warn('WhatsApp credential renewal failed'))
          .finally(() => {
            if (this.renewalTimer) schedule(day);
          });
      }, delay).unref();
    };
    schedule(0);
  }

  onModuleDestroy() {
    clearTimeout(this.renewalTimer);
    this.renewalTimer = undefined;
  }

  async findAssignment(
    receivingNumberId?: string,
  ): Promise<WhatsappOrderAssignment | null> {
    if (!receivingNumberId) return null;
    return this.settings.findOneBy({
      phoneNumberId: receivingNumberId,
      encryptedToken: Not(IsNull()),
    });
  }

  async findOrganizationAssignment(
    organizationId: string,
  ): Promise<WhatsappOrderSettings | null> {
    if (!organizationId) return null;
    return this.settings.findOneBy({ organizationId });
  }

  async getForOrganization(
    organizationId: string,
  ): Promise<WhatsappOrderSettingsDto> {
    const signup = this.signupConfig();
    const assignment = await this.findOrganizationAssignment(organizationId);
    const available = !!signup || !!assignment?.encryptedToken;
    const bot = assignment
      ? await this.users.findOneBy({
          id: assignment.botUserId,
          organization_id: organizationId,
        })
      : null;

    return {
      available,
      activationRequired: available && !assignment?.encryptedToken,
      botUserId: bot?.id ?? null,
      botUserName: bot?.name ?? null,
      signup,
      ...(assignment?.encryptedToken && {
        connectedPhoneNumberId: assignment.phoneNumberId,
        displayPhoneNumber: assignment.displayPhoneNumber ?? undefined,
        tokenExpiresAt: assignment.tokenExpiresAt?.toISOString(),
        reauthorizationRequired:
          assignment.reauthorizationRequired ||
          (assignment.tokenExpiresAt?.getTime() ?? Infinity) <= Date.now(),
      }),
    };
  }

  async save(user: AuthenticatedUser, input: UpdateWhatsappOrderSettingsDto) {
    if (input.signup) return this.connect(user, input.signup, input.botUserId);

    const organizationId = user.org_id;
    const existing = await this.findOrganizationAssignment(organizationId);
    if (!existing?.encryptedToken) {
      throw new ConflictException('Conecta un número de WhatsApp en Meta.');
    }
    const botUserId = await this.getBotUserId(
      user,
      input.botUserId ?? existing.botUserId,
    );
    await this.settings.update({ organizationId }, { botUserId });
    return this.getForOrganization(organizationId);
  }

  getAccessToken(assignment: WhatsappOrderAssignment): string | undefined {
    if (!assignment.encryptedToken || assignment.reauthorizationRequired)
      return undefined;
    const key = whatsappCredentialKey(this.appConfig.whatsapp.encryptionKey);
    if (!key) return undefined;
    try {
      return decryptWhatsappToken(
        assignment.encryptedToken,
        key,
        this.credentialScope(assignment),
      );
    } catch {
      this.logger.error('Could not decrypt a WhatsApp credential');
      return undefined;
    }
  }

  async flagInvalidToken(assignment: WhatsappOrderAssignment) {
    if (!assignment.encryptedToken) return;
    await this.settings.update(
      {
        organizationId: assignment.organizationId,
        phoneNumberId: assignment.phoneNumberId,
        encryptedToken: assignment.encryptedToken,
      },
      { reauthorizationRequired: true },
    );
  }

  private async connect(
    user: AuthenticatedUser,
    signup: WhatsappSignupDto,
    selectedBotUserId?: string,
  ) {
    const configuration = this.signupConfig();
    const key = whatsappCredentialKey(this.appConfig.whatsapp.encryptionKey);
    if (!configuration || !key) {
      throw new ConflictException(
        'El servidor no tiene habilitada la conexión con Meta.',
      );
    }

    const organizationId = user.org_id;
    if (signup.organizationId !== organizationId) {
      throw new ForbiddenException(
        'La organización activa cambió. Inicia la conexión de nuevo.',
      );
    }

    const { phoneNumberId, businessAccountId } = signup;
    const owner = await this.settings.findOneBy({ phoneNumberId });
    if (owner && owner.organizationId !== organizationId)
      throw this.phoneConflict();

    const existing = await this.findOrganizationAssignment(organizationId);
    const botUserId = await this.getBotUserId(
      user,
      selectedBotUserId ?? existing?.botUserId,
    );
    const graph = this.graph(configuration);

    try {
      const { token, expiresAt } = await graph.exchange(signup.code);
      const displayPhoneNumber = await graph.ensureSubscription(
        token,
        businessAccountId,
        phoneNumberId,
      );
      const encryptedToken = encryptWhatsappToken(
        token,
        key,
        this.credentialScope({ organizationId, phoneNumberId }),
      );

      // The unique organization and phone constraints enforce ownership on concurrent saves.
      await this.settings.upsert(
        {
          phoneNumberId,
          organizationId,
          botUserId,
          businessAccountId,
          displayPhoneNumber,
          encryptedToken,
          tokenExpiresAt: expiresAt,
          reauthorizationRequired: false,
        },
        ['organizationId'],
      );
    } catch (error) {
      if (this.isUniqueViolation(error)) throw this.phoneConflict();
      if (error instanceof WhatsappGraphError) {
        throw new BadGatewayException(
          'Meta no pudo autorizar o activar el número. Inicia la conexión de nuevo.',
        );
      }
      throw error;
    }

    return this.getForOrganization(organizationId);
  }

  private async renewExpiringTokens(graph: WhatsappGraph, key: Buffer) {
    const due = await this.settings.findBy({
      tokenExpiresAt: LessThanOrEqual(new Date(Date.now() + renewalWindow)),
      reauthorizationRequired: false,
    });
    for (const candidate of due) {
      try {
        await this.settings.manager.transaction(async (transaction) => {
          const repo = transaction.getRepository(WhatsappOrderSettings);
          const assignment = await repo.findOne({
            where: { organizationId: candidate.organizationId },
            lock: { mode: 'pessimistic_write', onLocked: 'skip_locked' },
          });
          if (
            !assignment?.encryptedToken ||
            !assignment.tokenExpiresAt ||
            assignment.reauthorizationRequired ||
            assignment.tokenExpiresAt.getTime() > Date.now() + renewalWindow
          )
            return;

          if (assignment.tokenExpiresAt.getTime() <= Date.now()) {
            await repo.update(assignment.phoneNumberId, {
              reauthorizationRequired: true,
            });
            return;
          }
          const scope = this.credentialScope(assignment);
          const current = decryptWhatsappToken(
            assignment.encryptedToken,
            key,
            scope,
          );
          try {
            const { token, expiresAt } = await graph.renew(current);
            if (expiresAt && expiresAt <= assignment.tokenExpiresAt) {
              throw new WhatsappGraphError();
            }
            await repo.update(assignment.phoneNumberId, {
              encryptedToken: encryptWhatsappToken(token, key, scope),
              tokenExpiresAt: expiresAt,
            });
          } catch (error) {
            if (!(error instanceof WhatsappGraphError) || error.code !== 190)
              throw error;
            await repo.update(assignment.phoneNumberId, {
              reauthorizationRequired: true,
            });
          }
        });
      } catch {
        this.logger.warn('Could not renew an expiring WhatsApp credential');
      }
    }
  }

  private signupConfig(): WhatsappSignupConfigDto | undefined {
    const { appId, signupConfigId, appSecret, encryptionKey, apiVersion } =
      this.appConfig.whatsapp;
    const version = apiVersion || 'v27.0';
    return appId &&
      /^\d+$/.test(appId) &&
      signupConfigId &&
      /^\d+$/.test(signupConfigId) &&
      appSecret &&
      whatsappCredentialKey(encryptionKey) &&
      /^v\d+\.\d+$/.test(version)
      ? { appId, configId: signupConfigId, apiVersion: version }
      : undefined;
  }

  private graph({ appId, apiVersion }: WhatsappSignupConfigDto) {
    return new WhatsappGraph(
      apiVersion,
      appId,
      this.appConfig.whatsapp.appSecret!,
    );
  }

  private credentialScope({
    organizationId,
    phoneNumberId,
  }: Pick<WhatsappOrderAssignment, 'organizationId' | 'phoneNumberId'>) {
    return `${organizationId}:${phoneNumberId}`;
  }

  private async getBotUserId(user: AuthenticatedUser, selected?: string) {
    const bot = await this.users.findOneBy({
      id: selected ?? user.sub,
      organization_id: user.org_id,
    });
    if (!bot)
      throw new NotFoundException(
        'No se encontró el responsable en esta organización.',
      );
    return bot.id;
  }

  private phoneConflict() {
    return new ConflictException(
      'El número de WhatsApp no está disponible para esta organización.',
    );
  }

  private isUniqueViolation(error: unknown) {
    return (
      error instanceof QueryFailedError &&
      (error.driverError as { code?: string }).code === '23505'
    );
  }
}

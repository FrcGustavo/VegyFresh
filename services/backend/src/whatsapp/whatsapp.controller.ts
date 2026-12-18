import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
  Query,
  Req,
  Res,
  ValidationPipe,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import type { Request, Response } from 'express';
import { WhatsappService } from './whatsapp.service';
import { CreateWhatsappDto } from './dto/create-whatsapp.dto';
import { Public } from '../auth/decorators/public.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Permissions } from '../auth/decorators/permissions.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthenticatedUser } from '../auth/types/authenticated-user.type';
import {
  UpdateWhatsappOrderSettingsDto,
  WhatsappOrderSettingsDto,
} from './dto/whatsapp-order-settings.dto';
import { WhatsappOrderSettingsService } from './whatsapp-order-settings.service';

type RawBodyRequest = Request & { rawBody?: string };

@ApiTags('whatsapp')
@Controller('whatsapp')
export class WhatsappController {
  constructor(
    private readonly whatsappService: WhatsappService,
    private readonly orderSettings: WhatsappOrderSettingsService,
  ) {}

  @Get('order-settings')
  @Roles('owner', 'admin')
  @Permissions('organization:manage')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Get WhatsApp order settings for the current organization',
  })
  @ApiOkResponse({ type: WhatsappOrderSettingsDto })
  getOrderSettings(@CurrentUser() user: AuthenticatedUser) {
    return this.orderSettings.getForOrganization(user.org_id);
  }

  @Patch('order-settings')
  @Roles('owner', 'admin')
  @Permissions('organization:manage')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Save WhatsApp order settings for the current organization',
  })
  @ApiOkResponse({ type: WhatsappOrderSettingsDto })
  updateOrderSettings(
    @CurrentUser() user: AuthenticatedUser,
    @Body(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    )
    input: UpdateWhatsappOrderSettingsDto,
  ) {
    return this.orderSettings.save(user, input);
  }

  @Get('webhook')
  @Public()
  @ApiOperation({ summary: 'Verify Meta WhatsApp webhook endpoint' })
  @ApiQuery({ name: 'hub.mode', required: false })
  @ApiQuery({ name: 'hub.verify_token', required: false })
  @ApiQuery({ name: 'hub.challenge', required: false })
  verifyWebhook(
    @Query('hub.mode') mode: string | undefined,
    @Query('hub.verify_token') verifyToken: string | undefined,
    @Query('hub.challenge') challenge: string | undefined,
    @Res() res: Response,
  ) {
    const validChallenge = this.whatsappService.verifyWebhook(
      mode,
      verifyToken,
      challenge,
    );

    if (!validChallenge) {
      return res.status(HttpStatus.FORBIDDEN).send('Forbidden');
    }

    return res.status(HttpStatus.OK).send(validChallenge);
  }

  @Post('webhook')
  @Public()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Receive incoming webhook events from Meta' })
  async handleWebhook(
    @Body() payload: unknown,
    @Headers('x-hub-signature-256') signature?: string,
    @Req() req?: RawBodyRequest,
  ) {
    await this.whatsappService.handleWebhook(payload, signature, req?.rawBody);
    return { received: true };
  }

  @Post('send')
  @ApiOperation({ summary: 'Send a direct WhatsApp message through Meta API' })
  async sendMessage(
    @CurrentUser() user: AuthenticatedUser,
    @Body() body: CreateWhatsappDto,
  ) {
    const assignment = await this.orderSettings.findOrganizationAssignment(
      user.org_id,
    );
    return this.whatsappService.sendTextMessage(body.to, body.text, assignment);
  }
}

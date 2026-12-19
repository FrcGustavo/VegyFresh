import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  Unique,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';

@Entity('whatsapp_order_settings')
@Unique('uq_whatsapp_order_settings_organization', ['organizationId'])
export class WhatsappOrderSettings {
  @PrimaryColumn({ name: 'phone_number_id', type: 'varchar' })
  phoneNumberId!: string;

  @Column({ name: 'organization_id', type: 'uuid' })
  organizationId!: string;

  @Column({ name: 'bot_user_id', type: 'uuid' })
  botUserId!: string;

  @Column({ name: 'business_account_id', type: 'varchar', nullable: true })
  businessAccountId!: string | null;

  @Column({ name: 'display_phone_number', type: 'varchar', nullable: true })
  displayPhoneNumber!: string | null;

  @Column({ name: 'encrypted_token', type: 'text', nullable: true })
  encryptedToken!: string | null;

  @Column({ name: 'token_expires_at', type: 'timestamptz', nullable: true })
  tokenExpiresAt!: Date | null;

  @Column({ name: 'reauthorization_required', default: false })
  reauthorizationRequired!: boolean;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn([
    { name: 'organization_id', referencedColumnName: 'organization_id' },
    { name: 'bot_user_id', referencedColumnName: 'id' },
  ])
  botUser!: User;
}
